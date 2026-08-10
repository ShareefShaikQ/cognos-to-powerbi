"""
test_cognos_connection.py
Run this BEFORE trying to wire Cognos into the FastAPI. It tests each
step in isolation (connect -> login -> browse -> fetch one report) and
prints exactly where it fails, so we're debugging from real evidence
instead of guessing.

Run:
    python test_cognos_connection.py
"""
import os
import sys
from dotenv import load_dotenv

load_dotenv()


def check_config():
    print("[1/4] Checking .env configuration...")
    required = ["COGNOS_BASE_URL", "COGNOS_NAMESPACE", "COGNOS_USERNAME", "COGNOS_PASSWORD"]
    missing = [k for k in required if not os.environ.get(k)]
    if missing:
        print(f"      FAILED: missing from .env: {', '.join(missing)}")
        print("      Add these to your .env file (see .env.example) and re-run.")
        return False
    print(f"      OK -- COGNOS_BASE_URL = {os.environ.get('COGNOS_BASE_URL')}")
    print(f"      OK -- COGNOS_NAMESPACE = {os.environ.get('COGNOS_NAMESPACE')}")
    print(f"      OK -- COGNOS_USERNAME = {os.environ.get('COGNOS_USERNAME')}")
    print("      OK -- COGNOS_PASSWORD is set (not printing it)")
    return True


def check_login():
    print("\n[2/4] Attempting login...")
    from cognos_connector import CognosClient, CognosConnectionError
    try:
        client = CognosClient()
        result = client.login()
        print("      SUCCESS -- logged in.")
        return client
    except CognosConnectionError as e:
        print(f"      FAILED: {e}")
        return None


def check_browse(client):
    print("\n[3/4] Attempting to browse root content...")
    from cognos_connector import CognosConnectionError
    try:
        items = client.browse_folder()
        count = len(items.get("items", items)) if isinstance(items, dict) else len(items)
        print(f"      SUCCESS -- found {count} item(s) at root.")
        print("      First few items (to find a report ID to test with):")
        raw_items = items.get("items", items) if isinstance(items, dict) else items
        for item in raw_items[:5]:
            print(f"        - id={item.get('id', '?')}  name={item.get('defaultName', item.get('name', '?'))}  type={item.get('type', '?')}")
        return True
    except CognosConnectionError as e:
        print(f"      FAILED: {e}")
        return False


def check_fetch_report(client, report_id):
    print(f"\n[4/4] Attempting to fetch specification for report_id={report_id}...")
    from cognos_connector import CognosConnectionError
    try:
        xml = client.get_report_specification(report_id)
        print(f"      SUCCESS -- got {len(xml)} characters of XML.")
        print(f"      First 200 chars: {xml[:200]}")
        with open("cognos_fetched_report.xml", "w", encoding="utf-8") as f:
            f.write(xml)
        print("      Saved to cognos_fetched_report.xml -- try running main.py on it:")
        print("      python main.py cognos_fetched_report.xml")
        return True
    except CognosConnectionError as e:
        print(f"      FAILED: {e}")
        return False


if __name__ == "__main__":
    if not check_config():
        sys.exit(1)

    client = check_login()
    if not client:
        sys.exit(1)

    if not check_browse(client):
        sys.exit(1)

    report_id = sys.argv[1] if len(sys.argv) > 1 else None
    if report_id:
        check_fetch_report(client, report_id)
    else:
        print("\n[4/4] SKIPPED -- no report_id given.")
        print("      Copy an 'id' value from the browse results above, then run:")
        print("      python test_cognos_connection.py <report_id>")

    client.logout()
    print("\nDone.")