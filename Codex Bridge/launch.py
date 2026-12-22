"""Start the workbench without converting local Windows paths through cmd.exe."""
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent


def launch(root=ROOT):
    pythonw = Path(sys.executable).with_name("pythonw.exe")
    if sys.version_info < (3, 11) or os.name != "nt" or not pythonw.is_file():
        raise SystemExit("Install Windows Python 3.11 or newer, including pythonw.exe.")
    files = ("Bridge.pyw", "desktop/BridgeDesk.exe", "desktop/Bridge.ico",
             "desktop/Microsoft.Web.WebView2.Core.dll",
             "desktop/Microsoft.Web.WebView2.WinForms.dll",
             "desktop/WebView2Loader.dll", "workbench/app.js", "workbench/app.css")
    if not all((root / name).is_file() for name in files):
        raise SystemExit("Build first. In the project root run npm ci --ignore-scripts and npm run build.")
    env = os.environ.copy()
    for name in ("CODEX_THREAD_ID", "CODEX_TURN_ID", "CODEX_BRIDGE_TOKEN"):
        env.pop(name, None)
    subprocess.Popen(
        [str(pythonw), "-I", "-B", "-X", "utf8", str(root / "Bridge.pyw")],
        cwd=root, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW,
    )


if __name__ == "__main__":
    launch()
