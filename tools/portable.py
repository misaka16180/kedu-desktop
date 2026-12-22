"""Build and verify a local Windows x64 ZIP. No installer, user profile or publishing."""
from __future__ import annotations

from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import argparse
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_source as gate
import build_desktop as desktop

ROOT = gate.ROOT
NAME = "python-3.14.11-embed-amd64.zip"
URL = "https://www.python.org/ftp/python/3.14.11/" + NAME
DIGEST = "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964"
SIZE = 12663205
CACHE = ROOT/".build"


def verify_runtime(data):
    gate.require(len(data) == SIZE and sha256(data).hexdigest() == DIGEST,
                 "Unexpected Python distribution. Check the pinned package in .build.")
    return data


def download():
    cache = CACHE/NAME
    if cache.is_file():
        return verify_runtime(cache.read_bytes())
    print("Downloading the pinned embeddable CPython build from python.org.", flush=True)
    for attempt in range(3):
        try:
            with urlopen(URL, timeout=50) as stream:
                payload = stream.read(SIZE+1)
            if len(payload) < SIZE:
                raise OSError("incomplete download")
            verify_runtime(payload)
            with tempfile.NamedTemporaryFile(dir=CACHE, delete=False) as tmp:
                tmp.write(payload)
            os.replace(tmp.name, cache)
            return payload
        except OSError as exc:
            if attempt == 2 or (isinstance(exc, HTTPError) and exc.code not in (408, 429, 500, 502, 503, 504)):
                raise
            time.sleep(2**attempt)


def runtime_files(blob):
    with ZipFile(io.BytesIO(verify_runtime(blob))) as archive:
        names = archive.namelist()
        gate.require(len(set(names)) == len(names) and all(Path(n).name == n for n in names),
                     "Unexpected runtime layout")
        gate.require({"pythonw.exe", "python.exe", "python314._pth", "LICENSE.txt"} <= set(names),
                     "Incomplete runtime")
        return {"runtime/" + n: archive.read(n) for n in names}


def compile_launcher(temp):
    compiler = Path(os.environ["SystemRoot"])/"Microsoft.NET"/"Framework64"/"v4.0.30319"/"csc.exe"
    args = [str(compiler), "/nologo", "/target:winexe", "/platform:x64", "/optimize+",
            "/codepage:65001", "/win32icon:" + str(desktop.DESK/"Bridge.ico"),
            "/out:ChatContinue.exe", "/r:System.Windows.Forms.dll", str(ROOT/"tools"/"Portable.cs")]
    subprocess.run(args, cwd=temp, check=True)
    return (temp/"ChatContinue.exe").read_bytes()


def include(source):
    # Include only reviewed source paths and the explicit generated set.
    files = {}
    for n, data in source.items():
        if (n.startswith(("licenses/", "codex-plugin/", "Codex Bridge/engine/", "Codex Bridge/workbench/"))
            or n in ("Codex Bridge/Bridge.pyw", "Codex Bridge/使用说明.md", "SECURITY.md",
                     "docs/bridge.md", "docs/bridge-guide.png", "docs/bridge-activate.png", "docs/bridge-verified.png",
                     "docs/first-rule.png", "docs/estimates.md", "docs/windows.md", "docs/system-tray.png", "docs/quit-confirm.png", "docs/release-assets.png", "docs/release-check.png",
                     "LICENSE", "THIRD_PARTY_NOTICES.md",
                     "src/pricelist.js", "src/valuation.js", "package-lock.json")):
            files[n] = data
    files["support/check.py"] = source["tools/portable_check.py"]
    files["support/native_quiet.py"] = source["tests/native_quiet.py"]
    files["README.md"] = (source["docs/portable.md"].replace(b"](../", b"](")
                          .replace(b"](estimates.md)", b"](docs/estimates.md)")
                          .replace(b"](bridge.md)", b"](docs/bridge.md)")
                          .replace(b"](windows.md)", b"](docs/windows.md)")
                          .replace(b"](windows.md#", b"](docs/windows.md#"))
    for n in sorted(gate.GENERATED):
        gate.require((ROOT/n).is_file() and not gate.link(ROOT/n), "Missing build output, run npm run build")
        files[n] = (ROOT/n).read_bytes()
    with ZipFile(io.BytesIO(desktop.checked((CACHE/desktop.PACKAGE).read_bytes()))) as sdk:
        for n in desktop.FILES:
            gate.require(sdk.read(n) == files["Codex Bridge/desktop/"+Path(n).name], "SDK file mismatch")
    return files


def write_zip(files, archive):
    with ZipFile(archive, "x", compression=ZIP_DEFLATED) as z:
        for name, data in sorted(files.items()):
            item = ZipInfo("ChatContinue/" + name, date_time=(2026,1,1,0,0,0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            z.writestr(item, data, compress_type=ZIP_DEFLATED, compresslevel=8)
    with ZipFile(archive) as z:
        gate.require(z.testzip() is None and len(z.namelist()) == len(files), "Broken portable zip")
        for name, data in files.items():
            gate.require(z.read("ChatContinue/"+name) == data, "Portable content mismatch")


def exercise(archive, temp):
    folder = temp/"检查 空白配置"
    with ZipFile(archive) as z:
        z.extractall(folder)
    root = folder/"ChatContinue"
    empty = folder/"profile"
    empty.mkdir()
    env = dict(os.environ, CODEX_HOME=str(empty), PATH=str(Path(os.environ["SystemRoot"])/"System32"))
    for k in ("OPENAI_API_KEY","CODEX_THREAD_ID","CODEX_TURN_ID","CODEX_BRIDGE_TOKEN",
              "GITHUB_TOKEN","GH_TOKEN","NPM_TOKEN","PYTHONHOME","PYTHONPATH"):
        env.pop(k, None)
    common = dict(cwd=temp, env=env, timeout=150, creationflags=subprocess.CREATE_NO_WINDOW, check=True)
    subprocess.run([str(root/"runtime"/"python.exe"), "-I", "-B", "-X", "utf8",
                    str(root/"support"/"check.py")], **common)
    subprocess.run([str(root/"ChatContinue.exe"), "--self-check"], **common)
    gate.require(not list(empty.iterdir()), "Unexpected profile write")
    print("PASS embedded Python, native launcher, WebView2 handshake, no profile writes.", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("output", type=Path, help="New .zip outside the project directory")
    target = ap.parse_args().output.resolve()
    gate.require(os.name == "nt" and target.suffix.lower() == ".zip" and
                 not target.is_relative_to(ROOT) and not target.exists(),
                 "Use Windows x64 and a new ZIP path outside the project")
    data = gate.source()
    files = include(data)
    files.update(runtime_files(download()))
    with tempfile.TemporaryDirectory(prefix="kedu-portable-", dir=target.parent, ignore_cleanup_errors=True) as tmp:
        temp = Path(tmp)
        files["ChatContinue.exe"] = compile_launcher(temp)
        print("Bundled MIT source archive:")
        gate.pack(data, temp/"Source.zip")
        files["Source.zip"] = (temp/"Source.zip").read_bytes()
        arc = temp/"Windows.zip"
        write_zip(files, arc)
        exercise(arc, temp)
        with target.open("xb") as out, arc.open("rb") as src:
            shutil.copyfileobj(src, out)
        gate.require(target.read_bytes() == arc.read_bytes(), "Copy mismatch")
    print("Windows",json.loads(data["package.json"])["version"],len(files),"files")
    print("SHA256",sha256(target.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
