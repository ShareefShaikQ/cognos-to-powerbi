"""
cognos_connector.py
Real Cognos Analytics connector -- replaces manual "export XML, upload
through Swagger" with a direct connection: authenticate, browse content,
fetch a report's XML specification.

IMPORTANT HONESTY NOTE: this has NOT been tested against a real Cognos
server. I (the assistant) have no network access to your Cognos instance
and no credentials -- I built this from the documented Cognos Analytics
REST API v1, which has been stable across 11.x, but your exact server
might differ slightly (custom auth provider, reverse proxy path, older
API version). Expect to debug this live, the same way we debugged the
Azure OpenAI integration together: run it, paste me the actual error, we
fix it from real evidence -- not guessing in advance.

CONFIGURE VIA .env (see .env.example):
    COGNOS_BASE_URL=https://your-cognos-server/api/v1
    COGNOS_NAMESPACE=LDAP          # ask your Cognos admin for the exact
                                    # namespace ID -- NOT always "LDAP"
    COGNOS_USERNAME=your_username
    COGNOS_PASSWORD=your_password

USAGE (see also test_cognos_connection.py for a step-by-step debug script):
    from cognos_connector import CognosClient
    client = CognosClient()
    client.login()
    items = client.browse_folder()          # root "My Folders" / "Team Content"
    xml = client.get_report_specification(report_id)
    client.logout()
"""
import os
import requests
from dotenv import load_dotenv

load_dotenv()


class CognosConnectionError(Exception):
    """Raised with as much diagnostic detail as possible -- these error
    messages are meant to be pasted back for debugging, not hidden."""
    pass


class CognosClient:
    def __init__(self):
        self.base_url = os.environ.get("COGNOS_BASE_URL", "").rstrip("/")
        self.namespace = os.environ.get("COGNOS_NAMESPACE", "")
        self.username = os.environ.get("COGNOS_USERNAME", "")
        self.password = os.environ.get("COGNOS_PASSWORD", "")
        self.session = requests.Session()
        self._logged_in = False

        if not all([self.base_url, self.namespace, self.username, self.password]):
            raise CognosConnectionError(
                "Missing Cognos config. Set COGNOS_BASE_URL, COGNOS_NAMESPACE, "
                "COGNOS_USERNAME, COGNOS_PASSWORD in your .env file."
            )

    def login(self):
        """POST /api/v1/session with CAM credentials. Cognos returns a
        session cookie (CAM passport) which requests.Session() stores and
        auto-sends on every subsequent call -- no manual header wiring
        needed after this succeeds.

        KNOWN VARIATION POINT: some Cognos deployments expect the
        parameters as a JSON body (below), others as query params, and a
        few custom auth providers need extra fields. If this 401s or
        404s, the error message will show exactly what was sent and what
        came back -- paste that and we adjust.
        """
        url = f"{self.base_url}/session"
        payload = {
            "parameters": [
                {"name": "CAMNamespace", "value": self.namespace},
                {"name": "CAMUsername", "value": self.username},
                {"name": "CAMPassword", "value": self.password},
            ]
        }
        try:
            response = self.session.post(url, json=payload, timeout=15)
        except requests.exceptions.ConnectionError as e:
            raise CognosConnectionError(
                f"Could not reach {url} -- check COGNOS_BASE_URL is correct "
                f"and reachable from this machine (VPN? firewall?). Raw error: {e}"
            )

        if response.status_code not in (200, 201):
            raise CognosConnectionError(
                f"Login failed: HTTP {response.status_code} from {url}. "
                f"Response body: {response.text[:500]}. "
                f"Common causes: wrong COGNOS_NAMESPACE (ask your Cognos admin "
                f"for the exact namespace ID, e.g. it might not be 'LDAP'), "
                f"wrong base URL path (some servers need /ibmcognos/api/v1 "
                f"or similar), or account lockout."
            )

        self._logged_in = True
        return response.json()

    def _require_login(self):
        if not self._logged_in:
            raise CognosConnectionError("Not logged in -- call client.login() first.")

    def browse_folder(self, folder_id: str = None):
        """List contents of a folder. No folder_id = root content store.

        KNOWN VARIATION POINT: the exact path for 'list my folder
        contents' varies by Cognos version -- this uses the documented
        /content/folders endpoint, but some servers expose it under
        /content or /content/tree instead. If this 404s, the error will
        show the exact URL tried."""
        self._require_login()
        url = f"{self.base_url}/content/folders" if not folder_id else f"{self.base_url}/content/folders/{folder_id}/items"
        response = self.session.get(url, timeout=15)
        if response.status_code != 200:
            raise CognosConnectionError(
                f"Browse failed: HTTP {response.status_code} from {url}. "
                f"Response body: {response.text[:500]}"
            )
        return response.json()

    def get_report_specification(self, report_id: str) -> str:
        """Fetch the raw XML specification for a report by its Cognos
        content ID (obtained from browse_folder()).

        KNOWN VARIATION POINT: the specification endpoint path is the
        part most likely to differ by version -- documented as
        /content/{id}/specification, but double-check against your
        server's actual API docs (usually at {base_url}/../help or ask
        your Cognos admin) if this 404s."""
        self._require_login()
        url = f"{self.base_url}/content/{report_id}/specification"
        response = self.session.get(url, timeout=30)
        if response.status_code != 200:
            raise CognosConnectionError(
                f"Fetching report specification failed: HTTP {response.status_code} "
                f"from {url}. Response body: {response.text[:500]}"
            )
        return response.text

    def logout(self):
        if self._logged_in:
            self.session.delete(f"{self.base_url}/session", timeout=10)
            self._logged_in = False