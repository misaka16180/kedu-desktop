"""Safety checks for the local-only candidate packaging command."""
from pathlib import Path
import runpy
from io import BytesIO
from unittest.mock import patch
import hashlib
import unittest

check = runpy.run_path(str(Path(__file__).resolve().parents[1]/"tools"/"check_source.py"))


class SourceGate(unittest.TestCase):
    def test_sensitive_names(self):
        for path in ["../outside.py","a/../../b.py","D:/config.json",
                     "Codex Bridge/workbench/app.js","Codex Bridge/desktop/BridgeDesk.exe",
                     "screens/private.png",".git/backend.py","files.db","logs.jsonl","auth.json",
                     "foo/.env","private.dpapi","node_modules/demo/main.js"]:
            with self.subTest(path=path):
                self.assertFalse(check["permitted"](path))

    def test_pattern_boundaries(self):
        for data in ["Bearer "+"q"*30,"token="+"'"+("t"*43)+"'",
                     "sk-"+"u"*28,"ghp_"+"x"*29, "C:" + "/Users/"+"tester/Desktop",
                     "-".join(["0"*8]+["a"*4]*3+["1"*12]),
                     "private@"+"host.tld"]:
            with self.assertRaisesRegex(ValueError,"withheld"):
                check["inspect_file"]("tests/redaction.py",data.encode())
        check["inspect_file"]("tests/example.py",b"user@example.org")

    def test_no_trailing_bytes(self):
        path = "docs/overview.png"
        data = (check["ROOT"]/path).read_bytes()
        check["inspect_file"](path,data)
        with self.assertRaisesRegex(ValueError,"PNG"):
            check["inspect_file"](path,data+b"unknown")

    def test_download_validation(self):
        fetch = runpy.run_path(str(check["ROOT"]/"tools"/"build_desktop.py"))["fetch"]
        with patch.dict(fetch.__globals__, SIZE=5, SHA=hashlib.sha256(b"abcde").hexdigest()):
            waits=[]
            data=iter([b"a", b"abcd", b"abcde"])
            self.assertEqual(fetch(lambda *a,**k: BytesIO(next(data)), waits.append), b"abcde")
            self.assertEqual(waits,[1,2])
            with self.assertRaisesRegex(SystemExit,"SHA-256"):
                fetch(lambda *a,**k: BytesIO(b"wrong"), self.fail)
            with self.assertRaisesRegex(SystemExit,"size"):
                fetch(lambda *a,**k: BytesIO(b"too big"), self.fail)
            waits.clear()
            with self.assertRaisesRegex(SystemExit,"three attempts"):
                fetch(lambda *a,**k: BytesIO(b"a"), waits.append)
            self.assertEqual(waits,[1,2])

    def test_no_zip_in_checkout(self):
        with self.assertRaisesRegex(ValueError,"outside the checkout"):
            check["pack"]({},check["ROOT"]/"internal.zip")
