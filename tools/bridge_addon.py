"""Build a reproducible, source-only registration kit for existing ChatContinue installs."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_STORED
import argparse
import io
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_source as gate

PARTS = ("Bridge.cmd", "README.md", "manage.py", "marketplace.json", "plugin.json", "stdio.json")


def build(files):
    parts = {"codex-plugin/" + n: files["codex-plugin/" + n] for n in PARTS}
    parts["codex-plugin/LICENSE"] = files["LICENSE"]
    out = io.BytesIO()
    with ZipFile(out, "w", compression=ZIP_STORED) as z:
        for name, data in sorted(parts.items()):
            item = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            data = data.replace(b"\r\n", b"\n")
            if name.endswith(".cmd"):
                data = data.replace(b"\n", b"\r\n")
            z.writestr(item, data)
    with ZipFile(out) as z:
        gate.require(z.testzip() is None and sorted(z.namelist()) == sorted(parts), "Plugin ZIP mismatch")
        for name, data in parts.items():
            gate.require(z.read(name).replace(b"\r\n", b"\n") == data.replace(b"\r\n", b"\n"),
                         "Plugin contents changed")
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Existing directory outside the source tree")
    dest = parser.parse_args().output.resolve()
    gate.require(dest.is_dir() and not dest.is_relative_to(gate.ROOT), "Use an external directory")
    files = gate.source()
    version = json.loads(files["package.json"])["version"]
    path = dest / ("ChatContinue-" + version + "-Bridge.zip")
    data = build(files)
    with path.open("xb") as f:
        f.write(data)
    gate.require(path.read_bytes() == data, "Read-back failed")
    print(sha256(data).hexdigest(), " ", path.name, sep="")


if __name__ == "__main__":
    main()
