"""Windows pipe + controller regressions with no external requests or real accounts."""
from pathlib import Path
from unittest.mock import Mock, patch
import errno
import io
import os
import runpy
import subprocess
import sys
import tempfile
import threading
import unittest

ROOT = Path(__file__).resolve().parents[1]
module = runpy.run_path(str(ROOT/"Codex Bridge"/"Bridge.pyw"))
Application = module["Application"]


class TrayExit(unittest.TestCase):
    def test_real_pipe_no_reply_after_exit(self):
        # The sibling closes its input before a slow callback completes.
        # A late flush on the old buffered pipe reproduced Win32 errno 22.
        for last in ("", '{"id":0,"event":"closing"}'):
            with self.subTest(last=last), tempfile.TemporaryDirectory() as home:
                root = Path(home)/"kedu-desktop"
                root.mkdir()
                app = Application(root)
                producer = subprocess.Popen
                sent = []
                def native(args, **kwargs):
                    self.assertEqual(Path(args[0]).name, "BridgeDesk.exe")
                    lines = ['{"id":0,"window":42}', '{"ns":"source","op":"status","id":4}']
                    if last:
                        lines += [last, '{"ns":"source","op":"status","id":5}']
                    program = "print(" + repr("\n".join(lines)) + ",flush=True)"
                    return producer([sys.executable,"-I","-B","-c",program], **kwargs)
                def slow(ns, op, data):
                    sent.append(op)
                    app.host.wait(timeout=5)
                    for _ in range(200):
                        if app.stopped:
                            break
                        threading.Event().wait(.005)
                    return {"connected": False}
                app.rt = Mock()
                app.plans.sampler = Mock()
                app.changes = Mock()
                app.feed = Mock()
                app.dispatch = slow
                with patch.object(subprocess, "Popen", native):
                    app.run(0, True)
                self.assertEqual(sent, ["status"])
                self.assertTrue(app.stopped and app.ready)
                self.assertEqual(app.host.returncode, 0)
                self.assertTrue(app.host.stdin.closed and app.host.stdout.closed)
                app.rt.close.assert_called_once()
                app.feed.stop.assert_called_once()
                app.plans.sampler.close.assert_called_once()

    def test_late_notifications_cannot_write(self):
        app = Application.__new__(Application)
        app.host = Mock(stdout=io.BytesIO(b'{"id":0,"event":"closing"}\n'))
        app.pipe = threading.Lock()
        app.stopped = False
        app.receive(*[Mock() for _ in range(5)])
        app.emit({"changed": True})
        app.host.stdin.write.assert_not_called()

    def test_all_resources_released_even_if_flush_fails(self):
        for code in (errno.EPIPE, errno.EINVAL, errno.ECONNRESET, errno.EACCES):
            with self.subTest(code=code):
                app = Application.__new__(Application)
                app.host,app.feed,app.plans,app.desk,app.rt = [Mock() for _ in range(5)]
                app.host.stdin.close.side_effect = OSError(code, "test")
                if code == errno.EACCES:
                    with self.assertRaises(PermissionError):
                        app.shutdown()
                else:
                    app.shutdown()
                app.host.wait.assert_called_once()
                app.rt.close.assert_called_once()
                app.desk.close.assert_called_once()
                app.plans.sampler.close.assert_called_once()
                app.feed.stop.assert_called_once()

    def test_startup_error_preserved_and_lock_released(self):
        lease = Mock()
        entry = module["main"]
        with tempfile.TemporaryDirectory() as home, patch.dict(os.environ, CODEX_HOME=home), \
                patch.dict(entry.__globals__, Lease=Mock(return_value=lease),
                           Application=Mock(side_effect=FileNotFoundError("missing"))):
            with self.assertRaises(FileNotFoundError):
                entry()
        lease.close.assert_called_once()

    def test_fast_reopen_gets_released_lease(self):
        lease = Mock()
        lease.acquire.side_effect = [False, True]
        entry = module["main"]
        app = Mock()
        with tempfile.TemporaryDirectory() as home, patch.dict(os.environ, CODEX_HOME=home), \
                patch.object(sys, "argv", ["Bridge.pyw"]), \
                patch.dict(entry.__globals__, Lease=Mock(return_value=lease),
                           Application=Mock(return_value=app)):
            entry()
        self.assertEqual(module["ROUTES"][0], "home")  # old analytics links keep working
        self.assertEqual(module["ROUTES"][13], "activity")
        app.run.assert_called_once_with(13, False)
        lease.close.assert_called_once()

    def test_plugin_shortcut_opens_only_the_bundled_folder(self):
        app = Application.__new__(Application)
        with patch.object(os, "startfile") as open_folder:
            with self.assertRaises(module["Problem"]):
                app.dispatch("desk", "bridgeFolder", {"path": "other"})
            open_folder.assert_not_called()
            self.assertTrue(app.dispatch("desk", "bridgeFolder", {}))
            open_folder.assert_called_once_with(str(module["ROOT"].parent / "codex-plugin"))
