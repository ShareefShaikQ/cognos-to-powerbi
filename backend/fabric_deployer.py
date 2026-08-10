"""
fabric_deployer.py
Deploys the merged, universal semantic model (from build_semantic_model.py
+ semantic_model_registry.py) directly to your Fabric workspace via the
Fabric REST API -- no manual Tabular Editor step, no clicking through
the portal.

AUTH: OAuth 2.0 Client Credentials flow (a service principal / "robot
account" logging in on the backend's behalf, no human, no browser) --
this is the correct choice for machine-to-machine auth, as opposed to SSO
which is for interactive human logins. See the conversation notes: this
is a DIFFERENT, separate thing from any future Cognos SSO discussion.

HONESTY NOTE (same as cognos_connector.py and the same reason): I have no
network access to your Fabric tenant and no credentials, so this is built
from Microsoft's documented Fabric REST API (verified via a live web
search of current Microsoft Learn docs while building this), but has NOT
been tested against your real tenant. Debug this the same way we debugged
Cognos and Azure OpenAI: run test_fabric_connection.py, paste me the
actual error, we fix it from real evidence.

CONFIGURE VIA .env:
    FABRIC_TENANT_ID=<Directory (tenant) ID from your app registration>
    FABRIC_CLIENT_ID=<Application (client) ID from your app registration>
    FABRIC_CLIENT_SECRET=<the client secret VALUE, copied once at creation>
    FABRIC_WORKSPACE_ID=<your workspace's ID -- found in its URL in the
                          Fabric portal, the GUID after /groups/>
    FABRIC_MODEL_NAME=Sales_Universal_Model   # whatever you want the ONE
                                                # shared model to be called

PREREQUISITES (see chat for full steps):
  1. App registration created in Microsoft Entra ID
  2. "Service principals can use Fabric APIs" enabled in Fabric Admin
     Portal -> Tenant settings
  3. The service principal added as Contributor on the target workspace
"""
import os
import json
import base64
import time
import requests
from dotenv import load_dotenv

load_dotenv()

TOKEN_URL_TEMPLATE = "https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"
FABRIC_API_BASE = "https://api.fabric.microsoft.com/v1"
FABRIC_SCOPE = "https://api.fabric.microsoft.com/.default"


class FabricDeploymentError(Exception):
    """Raised with full diagnostic detail -- paste these back for debugging."""
    pass


def _b64(obj) -> str:
    """Base64-encode a JSON-serializable object (or a raw string) the way
    the Fabric definition parts API expects."""
    text = obj if isinstance(obj, str) else json.dumps(obj)
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


class FabricClient:
    def __init__(self):
        self.tenant_id = os.environ.get("FABRIC_TENANT_ID", "")
        self.client_id = os.environ.get("FABRIC_CLIENT_ID", "")
        self.client_secret = os.environ.get("FABRIC_CLIENT_SECRET", "")
        self.workspace_id = os.environ.get("FABRIC_WORKSPACE_ID", "")

        missing = [k for k, v in {
            "FABRIC_TENANT_ID": self.tenant_id,
            "FABRIC_CLIENT_ID": self.client_id,
            "FABRIC_CLIENT_SECRET": self.client_secret,
            "FABRIC_WORKSPACE_ID": self.workspace_id,
        }.items() if not v]
        if missing:
            raise FabricDeploymentError(
                f"Missing Fabric config in .env: {', '.join(missing)}. "
                f"See fabric_deployer.py docstring for what each one is."
            )

        self._token = None

    def _authenticate(self) -> str:
        """OAuth 2.0 client credentials flow -- gets a token proving the
        service principal's identity, no human/browser involved."""
        url = TOKEN_URL_TEMPLATE.format(tenant_id=self.tenant_id)
        data = {
            "grant_type": "client_credentials",
            "client_id": self.client_id,
            "client_secret": self.client_secret,
            "scope": FABRIC_SCOPE,
        }
        try:
            response = requests.post(url, data=data, timeout=15)
        except requests.exceptions.ConnectionError as e:
            raise FabricDeploymentError(f"Could not reach {url}: {e}")

        if response.status_code != 200:
            raise FabricDeploymentError(
                f"Auth failed: HTTP {response.status_code} from {url}. "
                f"Response: {response.text[:500]}. "
                f"Common causes: wrong tenant/client ID, expired or wrong "
                f"client secret, or the app registration's client secret "
                f"was never actually created (only the app was)."
            )
        self._token = response.json()["access_token"]
        return self._token

    def _headers(self):
        if not self._token:
            self._authenticate()
        return {"Authorization": f"Bearer {self._token}", "Content-Type": "application/json"}

    def _poll_operation(self, operation_url: str, timeout_seconds: int = 120):
        """Fabric's create/update semantic model calls are long-running
        operations (LRO) -- they return immediately with a status URL,
        not the final result. Poll it until done."""
        elapsed = 0
        interval = 3
        while elapsed < timeout_seconds:
            response = requests.get(operation_url, headers=self._headers(), timeout=15)
            if response.status_code not in (200, 202):
                raise FabricDeploymentError(
                    f"Polling operation failed: HTTP {response.status_code}. "
                    f"Response: {response.text[:500]}"
                )
            body = response.json()
            status = body.get("status", "").lower()
            if status == "succeeded":
                return body
            if status == "failed":
                raise FabricDeploymentError(f"Fabric operation failed: {json.dumps(body)[:1000]}")
            time.sleep(interval)
            elapsed += interval
        raise FabricDeploymentError(f"Operation did not complete within {timeout_seconds}s: {operation_url}")

    def find_item_id(self, display_name: str, item_type: str):
        """Generic version of find_semantic_model_id -- works for any Fabric
        item type ('SemanticModel', 'Report', ...). Determines create vs
        update for deploy_item_from_folder / deploy_report_from_pbir."""
        url = f"{FABRIC_API_BASE}/workspaces/{self.workspace_id}/items?type={item_type}"
        response = requests.get(url, headers=self._headers(), timeout=15)
        if response.status_code != 200:
            raise FabricDeploymentError(
                f"Listing workspace items failed: HTTP {response.status_code}. "
                f"Response: {response.text[:500]}. "
                f"Common cause: the service principal isn't added as "
                f"Contributor on this workspace yet."
            )
        for item in response.json().get("value", []):
            if item.get("displayName") == display_name:
                return item.get("id")
        return None

    def _folder_definition_parts(self, folder_path: str, overrides: dict = None) -> list:
        """Walks a generated .SemanticModel/ or .Report/ folder on disk and
        turns every file into a Fabric definition part, preserving its
        relative path with forward slashes (Fabric always uses '/', even
        on Windows). `overrides` maps a relative path (e.g.
        'definition.pbir') to a dict/string to send INSTEAD of the file's
        on-disk content -- used to swap the byPath dataset reference for
        the byConnection one the Fabric REST API actually requires."""
        overrides = overrides or {}
        parts = []
        for root, _dirs, files in os.walk(folder_path):
            for fname in files:
                abs_path = os.path.join(root, fname)
                rel_path = os.path.relpath(abs_path, folder_path).replace(os.sep, "/")
                if rel_path in overrides:
                    parts.append({"path": rel_path, "payload": _b64(overrides[rel_path]), "payloadType": "InlineBase64"})
                    continue
                with open(abs_path, "r", encoding="utf-8") as f:
                    content = f.read()
                parts.append({"path": rel_path, "payload": _b64(content), "payloadType": "InlineBase64"})
        if not parts:
            raise FabricDeploymentError(f"No files found under {folder_path} -- nothing to deploy.")
        return parts

    def _create_or_update_item(self, item_type: str, display_name: str, parts: list) -> dict:
        """Shared create-vs-update logic for any Fabric item type, driven
        by folder-derived definition parts (see _folder_definition_parts)."""
        existing_id = self.find_item_id(display_name, item_type)
        if existing_id:
            url = f"{FABRIC_API_BASE}/workspaces/{self.workspace_id}/items/{existing_id}/updateDefinition?updateMetadata=True"
            response = requests.post(url, headers=self._headers(), json={"definition": {"parts": parts}}, timeout=30)
            action = "updated"
        else:
            url = f"{FABRIC_API_BASE}/workspaces/{self.workspace_id}/items"
            payload = {"displayName": display_name, "type": item_type, "definition": {"parts": parts}}
            response = requests.post(url, headers=self._headers(), json=payload, timeout=30)
            action = "created"

        if response.status_code not in (200, 201, 202):
            raise FabricDeploymentError(
                f"Deploy {item_type} ({action}) failed: HTTP {response.status_code} from {url}. "
                f"Response: {response.text[:800]}"
            )

        item_id = existing_id
        if response.status_code == 202:
            operation_url = response.headers.get("Location")
            if operation_url:
                result_body = self._poll_operation(operation_url)
                item_id = item_id or (result_body or {}).get("id")
        elif response.status_code in (200, 201):
            item_id = item_id or response.json().get("id")

        if not item_id:
            # Fabric didn't hand back an id inline (common on 202 without a
            # body) -- look it up by name now that create/update finished.
            item_id = self.find_item_id(display_name, item_type)

        return {"action": action, "item_id": item_id}

    def deploy_semantic_model_from_tmdl(self, sm_folder_path: str, display_name: str) -> dict:
        """Deploys a TMDL-format .SemanticModel/ folder (as written by
        tmdl_generator.generate_pbip_project) directly -- unlike
        deploy_semantic_model() above, which only handles the older
        single-file TMSL model.bim blob. Use this one for anything that
        went through tmdl_generator.py."""
        self._authenticate()
        parts = self._folder_definition_parts(sm_folder_path)
        result = self._create_or_update_item("SemanticModel", display_name, parts)
        return {"action": result["action"], "semantic_model_id": result["item_id"]}

    def deploy_report_from_pbir(self, report_folder_path: str, display_name: str, semantic_model_id: str) -> dict:
        """Deploys a PBIR-format .Report/ folder (as written by
        report_generator.generate_report_project). The folder's own
        definition.pbir uses a relative byPath reference (correct for
        opening locally in Desktop / Git) -- the Fabric REST API only
        accepts byConnection, so that one file's content is swapped for
        a byConnection reference to semantic_model_id before upload; every
        other file (report.json, pages/*, visuals/*) is sent unchanged."""
        if not semantic_model_id:
            raise FabricDeploymentError("deploy_report_from_pbir requires a semantic_model_id -- deploy the semantic model first.")
        self._authenticate()
        pbir_override = {
            "definition.pbir": {
                "version": "4.0",
                "datasetReference": {
                    "byConnection": {"connectionString": f"semanticmodelid={semantic_model_id}"}
                },
            }
        }
        parts = self._folder_definition_parts(report_folder_path, overrides=pbir_override)
        result = self._create_or_update_item("Report", display_name, parts)
        return {"action": result["action"], "report_id": result["item_id"]}

    def find_semantic_model_id(self, display_name: str):
        """Check whether a semantic model with this name already exists in
        the workspace -- determines create vs update. Kept for
        deploy_semantic_model() (the older TMSL model.bim path) below;
        new code should use find_item_id() instead."""
        url = f"{FABRIC_API_BASE}/workspaces/{self.workspace_id}/items?type=SemanticModel"
        response = requests.get(url, headers=self._headers(), timeout=15)
        if response.status_code != 200:
            raise FabricDeploymentError(
                f"Listing workspace items failed: HTTP {response.status_code}. "
                f"Response: {response.text[:500]}. "
                f"Common cause: the service principal isn't added as "
                f"Contributor on this workspace yet."
            )
        for item in response.json().get("value", []):
            if item.get("displayName") == display_name:
                return item.get("id")
        return None

    def _build_definition_parts(self, bim_model: dict) -> list:
        """TMSL-format definition parts. model.bim carries the actual
        tables/measures; definition.pbism and .platform are required
        boilerplate metadata files Fabric expects alongside it."""
        pbism = {"version": "4.0", "settings": {}}
        platform = {
            "$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
            "metadata": {"type": "SemanticModel", "displayName": bim_model.get("name", "SemanticModel")},
            "config": {"version": "2.0", "logicalId": "00000000-0000-0000-0000-000000000000"},
        }
        return [
            {"path": "model.bim", "payload": _b64(bim_model), "payloadType": "InlineBase64"},
            {"path": "definition.pbism", "payload": _b64(pbism), "payloadType": "InlineBase64"},
            {"path": ".platform", "payload": _b64(platform), "payloadType": "InlineBase64"},
        ]

    def deploy_semantic_model(self, bim_model: dict, display_name: str) -> dict:
        """Create the model if it doesn't exist yet, otherwise update it
        in place. Same display_name = same model, always -- this is what
        keeps it ONE universal model instead of a new one per deploy."""
        self._authenticate()
        parts = self._build_definition_parts(bim_model)
        existing_id = self.find_semantic_model_id(display_name)

        if existing_id:
            url = f"{FABRIC_API_BASE}/workspaces/{self.workspace_id}/semanticModels/{existing_id}/updateDefinition?updateMetadata=True"
            response = requests.post(url, headers=self._headers(), json={"definition": {"parts": parts}}, timeout=30)
            action = "updated"
        else:
            url = f"{FABRIC_API_BASE}/workspaces/{self.workspace_id}/semanticModels"
            payload = {"displayName": display_name, "definition": {"parts": parts}}
            response = requests.post(url, headers=self._headers(), json=payload, timeout=30)
            action = "created"

        if response.status_code not in (200, 201, 202):
            raise FabricDeploymentError(
                f"Deploy ({action}) failed: HTTP {response.status_code} from {url}. "
                f"Response: {response.text[:800]}"
            )

        if response.status_code == 202:
            operation_url = response.headers.get("Location")
            if operation_url:
                self._poll_operation(operation_url)

        return {"action": action, "semantic_model_id": existing_id or "created-see-workspace"}