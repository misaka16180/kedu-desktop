"""Build the WinForms host without copying installed app binaries."""
from __future__ import annotations
from http.client import IncompleteRead
import hashlib
import time
from urllib.error import HTTPError
import os
from pathlib import Path
import platform
import subprocess
import sys
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
DESK=ROOT/"Codex Bridge"/"desktop"
VERSION="1.0.4078.44"
PACKAGE=f"microsoft.web.webview2.{VERSION}.nupkg"
URL=f"https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{VERSION}/{PACKAGE}"
SIZE=9258495
SHA="dc4d1d9168df26b830398303e50210b6e1729f6ce5a7ac69d2c766852f489962"
FILES=("lib/net462/Microsoft.Web.WebView2.Core.dll",
       "lib/net462/Microsoft.Web.WebView2.WinForms.dll",
       "runtimes/win-x64/native/WebView2Loader.dll","LICENSE.txt","NOTICE.txt")

def checked(blob):
    if hashlib.sha256(blob).hexdigest()!=SHA:
        raise SystemExit("WebView2 archive has an unexpected SHA-256. Nothing from it was installed.")
    return blob

def fetch(opener=urlopen, pause=time.sleep):
    # Bound reads even if a mirror fails to send Content-Length. Retry an
    # incomplete transfer, never accept a different package of the same size.
    reason = "no data"
    for attempt in range(3):
        try:
            with opener(URL, timeout=45) as response:
                payload = bytearray()
                while len(payload) <= SIZE:
                    block = response.read(min(128*1024, SIZE+1-len(payload)))
                    if not block:
                        break
                    payload.extend(block)
            if len(payload) == SIZE:
                return checked(bytes(payload))
            if len(payload) > SIZE:
                raise SystemExit("Unexpected WebView2 package size. Build stopped.")
            reason = f"incomplete download ({len(payload)} of {SIZE} bytes)"
        except HTTPError as exc:
            if exc.code not in (408, 429, 500, 502, 503, 504):
                raise SystemExit(f"NuGet returned HTTP {exc.code}. Build stopped.") from None
            reason = f"HTTP {exc.code}"
        except (OSError, IncompleteRead) as exc:
            reason = type(exc).__name__
        if attempt < 2:
            print("NuGet transfer failed:",reason,"Retrying.",flush=True)
            pause(2**attempt)
    raise SystemExit(f"NuGet transfer failed after three attempts ({reason}). See CONTRIBUTING.md for offline setup.")


def main():
    if sys.version_info<(3,11) or os.name!="nt" or platform.machine().lower() not in ("amd64","x86_64"):
        raise SystemExit("Use Windows x64 and Python 3.11+.")
    compiler=Path(os.environ["SystemRoot"])/"Microsoft.NET"/"Framework64"/"v4.0.30319"/"csc.exe"
    if not compiler.is_file():
        raise SystemExit("Install the .NET Framework 4.x C# compiler.")
    if not (DESK/"Bridge.ico").is_file():
        raise SystemExit("Run npm run build to generate the application icon first.")
    cache=ROOT/".build"
    cache.mkdir(exist_ok=True)
    package=cache/PACKAGE
    if package.exists():
        checked(package.read_bytes())
    else:
        print("Fetching the pinned Microsoft WebView2 SDK from NuGet.",flush=True)
        blob=fetch()
        with tempfile.NamedTemporaryFile(dir=cache,delete=False) as tmp:
            tmp.write(blob)
        os.replace(tmp.name,package)
    with tempfile.TemporaryDirectory(dir=cache) as name:
        folder=Path(name)
        with ZipFile(package) as z:
            for item in FILES:
                (folder/Path(item).name).write_bytes(z.read(item))
        args=[str(compiler),"/nologo","/target:winexe","/platform:x64","/optimize+","/codepage:65001",
              "/win32icon:"+str(DESK/"Bridge.ico"),"/out:BridgeDesk.exe",
              "/r:System.Windows.Forms.dll","/r:System.Drawing.dll",
              "/r:Microsoft.Web.WebView2.Core.dll","/r:Microsoft.Web.WebView2.WinForms.dll",str(DESK/"Shell.cs")]
        subprocess.run(args,cwd=folder,check=True)
        for source in sorted(folder.iterdir()):
            os.replace(source,DESK/source.name)
    print("Built the desktop host for x64. The app was not launched.")

if __name__=="__main__":
    main()
