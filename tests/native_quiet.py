"""Host-only smoke test. No live Python bridge, account or worker is launched."""
import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import queue
import subprocess
import tempfile
import threading
import time

desktop = Path(__file__).resolve().parents[1] / "Codex Bridge" / "desktop"
user = ctypes.windll.user32
user.IsWindowVisible.argtypes = [wintypes.HWND]
user.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]


def main():
    with tempfile.TemporaryDirectory(prefix="kedu-桌面试运行 ", ignore_cleanup_errors=True) as temp:
        env = dict(os.environ, CODEX_HOME=temp)
        for key in ("CODEX_THREAD_ID","CODEX_TURN_ID","CODEX_BRIDGE_TOKEN","OPENAI_API_KEY"):
            env.pop(key,None)
        output = queue.Queue()
        proc = subprocess.Popen([str(desktop / "BridgeDesk.exe"), str(Path(temp) / "WebView"), "0", "quiet"],
            cwd=desktop, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW, env=env)
        def pump():
            for line in proc.stdout:
                output.put(json.loads(line))
            output.put(None)
        threading.Thread(target=pump, daemon=True).start()
        try:
            ready = output.get(timeout=30)
            assert ready and ready["id"]==0 and ready["window"],ready
            owner = wintypes.DWORD()
            user.GetWindowThreadProcessId(ready["window"],ctypes.byref(owner))
            assert owner.value == proc.pid
            def expect_source():
                for _ in range(20):
                    request = output.get(timeout=8)
                    assert request
                    if request.get("ns") == "source":
                        assert request["op"] == "status" and request["data"] == {}
                        proc.stdin.write((json.dumps({"id": request["id"], "value": {
                            "serial": 0, "connected": False, "auto": False}})+"\n").encode())
                        proc.stdin.flush()
                        return
                raise AssertionError("No subscription status event")
            expect_source()
            proc.stdin.write(b'{"sourceChanged":true}\n')
            proc.stdin.flush()
            expect_source()
            for _ in range(50):
                if not user.IsWindowVisible(ready["window"]): break
                time.sleep(.05)
            assert not user.IsWindowVisible(ready["window"])
            assert proc.poll() is None
        finally:
            proc.stdin.close()
            try:
                proc.wait(timeout=12)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(timeout=5)
                raise
        assert proc.returncode==0
        trailing = []
        while True:
            row = output.get(timeout=5)
            if row is None:break
            trailing.append(row)
        assert sum(row.get("event")=="closing" for row in trailing)==1,trailing
        print("PASS real WebView2 startup, valid window handle, tray source notifications, hidden state and clean exit. No backend connected.")


if __name__=="__main__":
    main()
