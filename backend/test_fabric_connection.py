"""
test_fabric_connection.py
Run this BEFORE wiring Fabric deployment into the FastAPI. Tests each step
in isolation -- config, auth, workspace access -- so we debug from real
evidence instead of guessing.

Run:
    python test_fabric_connection.py
"""
import os
import sys
from dotenv import load_dotenv

load_dotenv()


def check_config():
    print("[1/3] Checking .env configuration...")
    required = ["FABRIC_TENANT_ID", "FABRIC_CLIENT_ID", "FABRIC_CLIENT_SECRET", "FABRIC_WORKSPACE_ID"]
    missing = [k for k in required if not os.environ.get(k)]
    if missing:
        print(f"      FAILED: missing from .env: {', '.join(missing)}")
        return False
    print(f"      OK -- FABRIC_TENANT_ID = {os.environ.get('FABRIC_TENANT_ID')}")
    print(f"      OK -- FABRIC_CLIENT_ID = {os.environ.get('FABRIC_CLIENT_ID')}")
    print("      OK -- FABRIC_CLIENT_SECRET is set (not printing it)")
    print(f"      OK -- FABRIC_WORKSPACE_ID = {os.environ.get('FABRIC_WORKSPACE_ID')}")
    return True


def check_auth():
    print("\n[2/3] Attempting OAuth client credentials authentication...")
    from fabric_deployer import FabricClient, FabricDeploymentError
    try:
        client = FabricClient()
        client._authenticate()
        print("      SUCCESS -- got an access token.")
        return client
    except FabricDeploymentError as e:
        print(f"      FAILED: {e}")
        return None


def check_workspace_access(client):
    print("\n[3/3] Attempting to list semantic models in the workspace...")
    from fabric_deployer import FabricDeploymentError
    try:
        existing_id = client.find_semantic_model_id("__connectivity_test_probe__")
        print("      SUCCESS -- workspace is reachable and listable "
              "(no model named '__connectivity_test_probe__' exists, which is expected).")
        return True
    except FabricDeploymentError as e:
        print(f"      FAILED: {e}")
        return False


if __name__ == "__main__":
    if not check_config():
        sys.exit(1)
    client = check_auth()
    if not client:
        sys.exit(1)
    if not check_workspace_access(client):
        sys.exit(1)
    print("\nAll checks passed. You can now run: python build_semantic_model.py output/migration_summary.json")
    print("then deploy it via the /semantic-model/deploy endpoint (uvicorn api:app --reload -> /docs).")
