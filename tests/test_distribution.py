"""Public release boundaries. All OS integrations here are simulated."""
from pathlib import Path
from unittest.mock import patch
import hashlib
import json
import os
import runpy
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Distribution(unittest.TestCase):
    def test_subscription_link_is_click_only_and_fixed(self):
        with patch.object(os, "startfile", create=True) as launch:
            module = runpy.run_path(str(ROOT/"Codex Bridge"/"Bridge.pyw"))
            app = module["Application"].__new__(module["Application"])
            with self.assertRaises(module["Problem"]):
                app.dispatch("desk", "subscriptionGuide", {"extra": "value"})
            with self.assertRaises(module["Problem"]):
                app.dispatch("plan", "subscriptionGuide", {})
            launch.assert_not_called()
            self.assertTrue(app.dispatch("desk", "subscriptionGuide", {}))
            launch.assert_called_once_with("https://modeldial.com/subscriptions")
            launch.side_effect = OSError()
            with self.assertRaises(module["Problem"]):
                app.dispatch("desk", "subscriptionGuide", {})

    def test_download_progress_stays_within_the_reviewed_size(self):
        import io
        from contextlib import redirect_stdout
        meter = runpy.run_path(str(ROOT/"tools"/"one_click.py"))["download_progress"]
        output = io.StringIO()
        with patch.dict(meter.__globals__, SIZE=4), redirect_stdout(output):
            self.assertEqual(meter(io.BytesIO(b"demo")), b"demo")
            self.assertIn("100.0%", output.getvalue())
            self.assertEqual(meter(io.BytesIO(b"bad")), b"bad")
            with self.assertRaises(ValueError):
                meter(io.BytesIO(b"extra"))
            with patch("time.monotonic", side_effect=[0, 601]), self.assertRaises(RuntimeError):
                meter(io.BytesIO(b"demo"))

    def test_standalone_archive_uses_verified_runtime(self):
        packager = runpy.run_path(str(ROOT/"tools"/"portable.py"))
        verify = packager["verify_runtime"]
        with patch.dict(verify.__globals__, SIZE=4, DIGEST=hashlib.sha256(b"demo").hexdigest()):
            self.assertEqual(verify(b"demo"), b"demo")
            with self.assertRaises(ValueError):
                verify(b"Demo")
            with self.assertRaises(ValueError):
                verify(b"demo" + b"extra")
        self.assertTrue(packager["URL"].startswith("https://www.python.org/ftp/python/"))

    def test_mit_distribution_and_no_profile(self):
        package = json.loads((ROOT/"package.json").read_bytes())
        lock = json.loads((ROOT/"package-lock.json").read_bytes())
        self.assertEqual(package["license"], "MIT")
        self.assertEqual(lock["packages"][""]["license"], "MIT")
        self.assertIn("KEDU contributors", (ROOT/"LICENSE").read_text("utf8"))
        inventory = (ROOT/"tools"/"source-files.txt").read_text("utf8").splitlines()
        self.assertEqual(sorted(n for n in inventory if n.endswith(".json")),
                         ["Codex Bridge/engine/planner/radar.json", "codex-plugin/marketplace.json",
                          "codex-plugin/plugin.json", "codex-plugin/stdio.json", "package-lock.json", "package.json"])
        config = json.loads((ROOT/"codex-plugin"/"stdio.json").read_bytes())
        self.assertEqual(list(config["mcpServers"]), ["codex_bridge"])
        server = config["mcpServers"]["codex_bridge"]
        self.assertEqual(server["command"], "{python}")
        self.assertEqual(server["env"], {"CODEX_HOME": "{home}"})
        self.assertEqual(server["args"], ["-I", "-B", "-X", "utf8", "{entry}"])
        self.assertFalse(any(n.endswith((".mcp.json", "config.toml")) for n in inventory))
        self.assertNotIn("node_modules", inventory)
        self.assertIn("LICENSE", inventory)
        for name in ("benchmark-sample.cjs","mock.js","sample83.cjs"):
            self.assertFalse(any(n.endswith("/"+name) and not n.startswith("tests/") for n in inventory))

    def test_readme_example_matches_schema(self):
        ticks = chr(96)*3
        text = (ROOT/"docs"/"estimates.md").read_text("utf8")
        doc = json.loads(text.split(ticks+"json",1)[1].split(ticks,1)[0])
        self.assertEqual(doc["schema"], "kedu-benchmark-v1")
        self.assertEqual(doc["period"], "month")
        self.assertEqual(doc["currency"], "USD")
        self.assertEqual(len(doc["models"]), 1)
