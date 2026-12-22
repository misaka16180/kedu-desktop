"""Offline portable preflight. No account, network, Codex or worker is required."""
import os
from pathlib import Path
import runpy
import sys
import tempfile


def main():
    root = Path(__file__).resolve().parents[1]
    if not sys.flags.isolated or Path(sys.executable).resolve().parent != root/"runtime":
        raise RuntimeError("Expected private runtime")
    with tempfile.TemporaryDirectory(prefix="kedu-verify-") as tmp:
        os.environ["CODEX_HOME"] = tmp
        for k in ("OPENAI_API_KEY", "CODEX_THREAD_ID", "CODEX_TURN_ID", "CODEX_BRIDGE_TOKEN"):
            os.environ.pop(k, None)
        app = root/"Codex Bridge"
        # The application and worker stay imported, never invoked.
        runpy.run_path(str(app/"Bridge.pyw"), run_name="check_only")
        runpy.run_path(str(app/"engine"/"planner"/"worker.py"), run_name="check_only")
        runpy.run_path(str(app/"engine"/"mcp.py"), run_name="check_only")
        import ctypes, ssl, sqlite3, json
        if not ctypes.windll.kernel32 or not ssl.OPENSSL_VERSION or not sqlite3.sqlite_version:
            raise RuntimeError("Missing runtime extension")
        radar = json.loads((app/"engine"/"planner"/"radar.json").read_text("utf8"))
        if not radar.get("items") or list(Path(tmp).iterdir()):
            raise RuntimeError("Incomplete sample or unexpected state")
        # Host-only WebView handshake with its own temporary profile.
        runpy.run_path(str(root/"support"/"native_quiet.py"), run_name="__main__")


if __name__ == "__main__":
    main()
