"""Fresh desktop profile, CLI launcher and isolated stdio capability tests."""
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

APP = Path(__file__).resolve().parents[1] / "Codex Bridge"


class PublicBuild(unittest.TestCase):
    def test_stdio_unconfigured(self):
        calls = [
            {"id": 1, "method": "initialize",
             "params": {"protocolVersion": "2025-06-18", "capabilities": {},
                        "clientInfo": {"name": "offline-check", "version": "1"}}},
            {"method": "notifications/initialized"},
            {"id": 2, "method": "tools/list"},
            {"id": 3, "method": "tools/call", "params": {"name": "bridge_status", "arguments": {}}},
            {"id": 4, "method": "tools/call", "params": {"name": "bridge_receive",
              "arguments": {"alias": "@desk", "waitSeconds": 0}}},
            {"id": 5, "method": "ping"},
            {"id": 6, "method": "tools/call", "params": {"name": "bridge_receive",
              "arguments": {"alias": "sample", "threadId": "client-value"}}},
            {"id": 7, "method": "tools/call", "params": {"name": "bridge_decide",
              "_meta": {"threadId": "invalid"}, "arguments": {"alias": "@desk"}}},
        ]
        raw = "".join(json.dumps({**r, "jsonrpc": "2.0"}) + "\n" for r in calls)
        with tempfile.TemporaryDirectory(prefix="kedu-隔离 ") as temp:
            env = dict(os.environ, CODEX_HOME=temp)
            for name in ("CODEX_THREAD_ID","CODEX_TURN_ID","CODEX_BRIDGE_TOKEN","OPENAI_API_KEY"):
                env.pop(name,None)
            r = subprocess.run([sys.executable, "-I", "-B", "-X", "utf8", str(APP/"engine"/"mcp.py")],
                               input=raw, capture_output=True, text=True, encoding="utf8",
                               cwd=temp, env=env, timeout=15)
            self.assertEqual(r.returncode, 0, r.stderr[-400:])
            self.assertNotIn("Traceback", r.stderr)
            results = {row["id"]: row["result"] for row in map(json.loads, r.stdout.splitlines())}
            self.assertEqual(results[1]["protocolVersion"],"2025-06-18")
            self.assertEqual({t["name"] for t in results[2]["tools"]},
                             {"bridge_status","bridge_settings","bridge_receive","bridge_decide"})
            self.assertIn("未启用", results[3]["content"][0]["text"])
            self.assertTrue(results[4]["isError"])
            self.assertEqual(results[5], {})
            self.assertIn("身份", results[4]["content"][0]["text"])
            self.assertTrue(results[6]["isError"])
            self.assertTrue(results[7]["isError"])
            root = Path(temp)/"kedu-desktop"
            self.assertTrue(root.is_dir())
            self.assertFalse((root/"planner"/"schedule.db").exists())
            self.assertFalse((root/"delivery.db").exists())
            self.assertFalse((root/"reception.db").exists())

    def test_identified_agent_reaches_assigned_inbox_only(self):
        import uuid
        module = runpy.run_path(str(APP/"engine"/"mcp.py"))
        handler = module["agent_call"]
        with tempfile.TemporaryDirectory(prefix="kedu-agent-") as temp:
            cfg = module["Settings"](Path(temp))
            for alias, ctor in [("@desk", "Direct"), ("sample", "Inbox")]:
                who = str(uuid.uuid4())
                args = {"alias": alias}
                with patch.dict(handler.__globals__, {ctor: unittest.mock.Mock()}) as refs:
                    refs[ctor].return_value.worker.return_value = {"status":"empty"}
                    response = handler(cfg, {"name":"bridge_receive",
                                           "_meta":{"threadId":who}, "arguments":args})
                    self.assertNotIn("isError", response)
                    refs[ctor].return_value.worker.assert_called_once_with(who, "bridge_receive", args)
            self.assertFalse((cfg.root/"reception.db").exists())

    def test_launcher_path(self):
        launch = runpy.run_path(str(APP / "launch.py"))["launch"]
        with tempfile.TemporaryDirectory(prefix="kedu-中文 空格 ") as temp:
            root = Path(temp)
            with patch("subprocess.Popen") as popen:
                with self.assertRaises(SystemExit):
                    launch(root)
                popen.assert_not_called()
                for f in ("Bridge.pyw","desktop/BridgeDesk.exe","desktop/Bridge.ico",
                          "desktop/Microsoft.Web.WebView2.Core.dll",
                          "desktop/Microsoft.Web.WebView2.WinForms.dll","desktop/WebView2Loader.dll",
                          "workbench/app.js","workbench/app.css"):
                    (root/f).parent.mkdir(parents=True,exist_ok=True)
                    (root/f).touch()
                launch(root)
                popen.assert_called_once()
                cmd = popen.call_args.args[0]
                self.assertEqual(Path(cmd[-1]),root / "Bridge.pyw")
                self.assertIn("-I",cmd)
                self.assertEqual(popen.call_args.kwargs["cwd"],root)
                self.assertNotIn("CODEX_THREAD_ID",popen.call_args.kwargs["env"])
