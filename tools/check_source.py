"""Validate a reviewable source manifest. Never upload or edit the checkout."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
from urllib.parse import unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
LIST = "tools/source-files.txt"
EXCLUDED = {".git", ".build", "node_modules", "构建结果"}
GENERATED = {
    "Codex Bridge/workbench/" + name for name in ("app.js", "app.css", "LICENSES.txt")
} | {
    "Codex Bridge/desktop/" + name for name in (
        "BridgeDesk.exe", "Bridge.ico", "Microsoft.Web.WebView2.Core.dll",
        "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll", "LICENSE.txt", "NOTICE.txt")
}
PICTURES = {"docs/resume.png", "docs/first-rule.png", "docs/bridge-guide.png", "docs/bridge-activate.png", "docs/bridge-verified.png", "docs/overview.png", "docs/conversations.png", "docs/rules.png", "docs/quit-confirm.png",
            "docs/release-assets.png", "docs/release-check.png", "docs/system-tray.png"}
SUFFIXES = {".md", ".txt", ".svg", ".py", ".pyw", ".cjs", ".js", ".jsx", ".css", ".html", ".cs", ".cmd", ".bat"}
RAWFILES = {"LICENSE", ".gitignore", ".gitattributes", "package.json", "package-lock.json", "Codex Bridge/engine/planner/radar.json"}
RAWFILES.update({"codex-plugin/marketplace.json", "codex-plugin/plugin.json", "codex-plugin/stdio.json"})
PATTERNS = {
    "personal directory": r"(?i)(?:[A-Z]:[\\/]+(?:users|work|data|temp|program files|home)|/(?:Users|home)/[a-z0-9._-]+/)",
    "account address": r"(?i)\b[\w.+-]+@(?!(?:example\.(?:org|com|net)|localhost|[\w.-]+\.invalid)\b)[\w.-]+\.[a-z]{2,}\b",
    "literal identifier": r"(?i)\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b",
    "private key": r"-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----",
    "token": r"\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[\w]{25,}|github_pat_[\w]{25,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})",
    "authorization": r"(?i)\bbearer\s+[a-z0-9._-]{20,}",
    "credential literal": r"""(?i)\b(?:token|api[_-]?key|password|secret|codex_bridge_token|authorization|refresh_token)\b["']?\s*[:=]\s*['"][A-Za-z0-9._~+/=-]{18,}["']""",
    "personal URL": r"(?i)https?://[^@\s/?]+:[^@\s/?]+@|(?i:[?&](?:access_token|api_key|auth_token)=[a-z0-9_-]{10,})",
}


def require(test, why):
    if not test:
        raise ValueError(why)


def link(path):
    return path.is_symlink() or bool(
        getattr(path.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def disk_files():
    def fail(err):
        raise err
    for folder, dirs, files in os.walk(ROOT, onerror=fail, followlinks=False):
        here = Path(folder)
        for name in dirs.copy():
            path = here/name
            if here == ROOT and name in EXCLUDED:
                dirs.remove(name)
            else:
                require(not link(path), "linked directory outside release policy")
        for name in files:
            path = here/name
            rel = path.relative_to(ROOT).as_posix()
            if rel == ".git":
                continue
            require(not link(path) and path.is_file(), "linked or nonregular file")
            if rel not in GENERATED:
                yield rel


def permitted(name):
    path = PurePosixPath(name)
    return (
        not path.is_absolute() and not {"..", ""}.intersection(path.parts)
        and path.as_posix() == name and not re.search(r"[:\\\x00-\x1f]", name)
        and not set(path.parts).intersection(EXCLUDED)
        and name not in GENERATED and not any(t.startswith(".") for t in path.parts[1:])
        and (name in PICTURES or name in RAWFILES or path.suffix in SUFFIXES)
    )


def inspect_picture(name, data):
    require(data.startswith(b"\x89PNG\r\n\x1a\n"), name+" is not a PNG")
    pos = 8
    seen = []
    while pos+12 <= len(data):
        length = int.from_bytes(data[pos:pos+4], "big")
        kind = data[pos+4:pos+8]
        require(kind in (b"IHDR", b"sRGB", b"gAMA", b"pHYs", b"cHRM", b"IDAT", b"IEND"),
                name+" has unreviewed metadata")
        seen.append(kind)
        pos += 12 + length
        if kind == b"IEND":
            break
    require(pos == len(data) and seen[:1] == [b"IHDR"] and b"IDAT" in seen and seen[-1:] == [b"IEND"],
            name+" has unexpected PNG structure")


def inspect_file(name, data):
    require(permitted(name), "disallowed release path")
    require(0 < len(data) < 3_000_000, name+" has an unexpected size")
    if name in PICTURES:
        return inspect_picture(name, data)
    text = data.decode("utf-8-sig")
    require("\x00" not in text, name+" contains binary data")
    for why, pattern in PATTERNS.items():
        match = re.search(pattern, text)
        if match:
            line = text.count("\n", 0, match.start())+1
            raise ValueError(f"{name} line {line}, review {why}. Content withheld.")
    if name.endswith(".md"):
        for dest in re.findall(r"\]\(([^)]+)\)", text):
            if dest.startswith(("https://", "#")):
                continue
            target = (ROOT/name).parent / unquote(dest.split("#")[0])
            require(target.resolve().is_relative_to(ROOT) and target.is_file(), name+" has a missing local link")


def source():
    found = set(disk_files())
    require(LIST in found, "missing manifest")
    names = (ROOT/LIST).read_text("utf8").splitlines()
    require(names == sorted(set(names)) and len({x.casefold() for x in names}) == len(names),
            "manifest must be sorted, without duplicates")
    missing, extra = set(names)-found, found-set(names)
    require(not missing and not extra, f"manifest mismatch, {len(missing)} missing and {len(extra)} unreviewed files")
    if (ROOT/".git").exists():
        tracked = subprocess.check_output(["git","ls-files","-z","--cached"],cwd=ROOT)
        require(set(tracked.decode("utf8").split("\0"))-{""} <= found,
                "files outside the approved manifest in the Git index")
    files = {}
    for name in names:
        require(permitted(name), "unapproved source filename")
        data = (ROOT/name).read_bytes()
        inspect_file(name, data)
        files[name] = data
    package = json.loads(files["package.json"])
    lock = json.loads(files["package-lock.json"])
    require(package["private"] is True and package["license"] == lock["packages"][""]["license"] == "MIT",
            "review project license or npm publish guard")
    require(hashlib.sha256(files["LICENSE"].replace(b"\r\n",b"\n")).hexdigest() ==
            "9653ff2e3b0ccb2187fd04990ab87a8f4510d185e4506651a63c41adc83476e2", "review MIT license text and attribution")
    require(lock["packages"][""]["version"] == package["version"], "root version mismatch")
    require(package["version"] == lock["version"] and package["name"] == lock["name"], "lock metadata mismatch")
    market, plugin, stdio = (json.loads(files["codex-plugin/" + n + ".json"])
                             for n in ("marketplace", "plugin", "stdio"))
    require(market["name"] == "kedu-local" and len(market["plugins"]) == 1
            and market["plugins"][0]["name"] == plugin["name"] == "codex-bridge"
            and market["plugins"][0]["source"] == {"source": "local", "path": "./bridge"}
            and market["plugins"][0]["policy"] == {"installation": "AVAILABLE", "authentication": "ON_USE"}
            and plugin["version"] == package["version"] and plugin["license"] == "MIT"
            and plugin["mcpServers"] == "./.mcp.json", "review Codex plugin identity, policy and version")
    require(stdio == {"mcpServers": {"codex_bridge": {
        "command": "{python}", "args": ["-I", "-B", "-X", "utf8", "{entry}"],
        "cwd": "{engine}", "env": {"CODEX_HOME": "{home}"}, "startup_readiness": "connection",
        "startup_timeout_sec": 12, "required": False,
    }}}, "only the unexpanded, reviewed stdio template may ship")
    label = re.sub(r"(?:\.0)?-rc\.(\d+)$", r" RC\1", package["version"])
    for path in ("Codex Bridge/使用说明.md", "docs/windows.md"):
        heading = files[path].decode("utf8").split("## ", 1)[0]
        require(f"**ChatContinue {label}**" in heading, f"{path}: expected {label} in the introduction")
    require(market["interface"]["displayName"] == "ChatContinue · 本机"
            and plugin["interface"]["displayName"] == "ChatContinue Bridge"
            and "Build-ChatContinue.bat" in files and package["name"] == "chatcontinue-desktop",
            "desktop and Bridge must use the same public identity")
    for name in ("README.md", "docs/bridge.md", "docs/windows.md", "codex-plugin/README.md",
                 "site/index.html", "site/guide.html", "site/guide.js", "site/tour.html",
                 "src/kedu.css", "src/board.jsx", "Codex Bridge/使用说明.md",
                 "Codex Bridge/engine/bridge_core.py", "Codex Bridge/engine/mcp.py"):
        text = files[name].decode("utf8")
        for tag in re.findall(r"(?:\bRC|rc\.)([0-9]+)\b", text):
            require(package["version"].endswith("-rc." + tag), name + ": inconsistent release version")
        require(not re.search(r"(?:Kedu-[0-9]|KEDU\.exe|Build-KEDU\.bat)", text, re.I),
                name + ": check application and download names")
    for name,row in lock["packages"].items():
        if not name:
            continue
        url = urlsplit(row["resolved"])
        require(url.scheme == "https" and url.netloc == "registry.npmjs.org" and not url.query
                and row["integrity"].startswith("sha512-"), "review dependency origin")
    radar = json.loads(files["Codex Bridge/engine/planner/radar.json"])
    require(radar["batch"] in files["THIRD_PARTY_NOTICES.md"].decode("utf8"),"initial Radar attribution is stale")
    return files


def pack(files, target):
    target = target.resolve()
    require(target.suffix.lower() == ".zip" and not target.is_relative_to(ROOT),
            "write the source ZIP outside the checkout")
    with ZipFile(target, "x", compression=ZIP_DEFLATED) as archive:
        for name, data in files.items():
            info = ZipInfo("kedu-desktop/"+name, date_time=(2026,1,1,0,0,0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=9)
    with ZipFile(target) as archive:
        require(archive.testzip() is None and len(archive.namelist())==len(files),"read-back failed")
        for name, data in files.items():
            require(archive.read("kedu-desktop/"+name)==data, "content mismatch")
    print("SHA256",hashlib.sha256(target.read_bytes()).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zip", type=Path)
    args = parser.parse_args()
    try:
        files = source()
        print(f"PASS {len(files)} reviewed source paths, clean manifest and dependency origins.")
        if args.zip:
            pack(files, args.zip)
    except (OSError, UnicodeError, ValueError, KeyError) as exc:
        raise SystemExit("Check failed. "+str(exc)) from None


if __name__=="__main__":
    main()
