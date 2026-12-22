"""Windows integration check with the real local Codex CLI and two trusted ZIPs.

No login, thread, model turn, API binding, host environment or existing profile.
Use an extracted checkout and a matching reviewed plugin package.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
from queue import Queue
import shutil
import subprocess as sp
import sys
import tempfile
import threading
import tomllib
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import bridge_addon
import check_source

NAMES = {"bridge_settings", "bridge_status", "bridge_receive", "bridge_decide"}


def environment(folder, cli):
    env = {k: v for k, v in os.environ.items() if k.upper() in (
        "WINDIR", "SYSTEMROOT", "SYSTEMDRIVE", "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMDATA",
        "NUMBER_OF_PROCESSORS", "OS", "PATHEXT", "PROCESSOR_ARCHITECTURE", "COMSPEC")}
    for key in ("USERPROFILE", "LOCALAPPDATA", "APPDATA", "CODEX_HOME", "HOME", "TEMP", "TMP"):
        root = folder / ("测试 配置" if key == "CODEX_HOME" else key)
        root.mkdir()
        env[key] = str(root)
    env["PATH"] = os.pathsep.join([str(cli.parent), str(Path(env["SYSTEMROOT"]) / "System32")])
    return env


def discover(temp, cli, env):
    """Only ask for this plugin's tools. Never create or resume a conversation."""
    proc = sp.Popen([str(cli), "app-server", "--stdio"], cwd=temp, env=env, stdin=sp.PIPE,
                    stdout=sp.PIPE, stderr=sp.DEVNULL, creationflags=sp.CREATE_NO_WINDOW)
    messages = Queue()

    def collect():
        for line in proc.stdout:
            msg = json.loads(line)
            if "id" in msg:
                messages.put(msg)

    thread = threading.Thread(target=collect, daemon=True)
    thread.start()

    def call(num, name, params):
        msg = dict(method=name, params=params)
        if num:
            msg["id"] = num
        proc.stdin.write((json.dumps(msg) + "\n").encode())
        proc.stdin.flush()
        if num:
            answer = messages.get(timeout=30)
            assert answer.get("id") == num and "result" in answer, name
            return answer["result"]

    try:
        call(1, "initialize", dict(clientInfo=dict(name="kedu_bridge_test", version="1"),
                                   capabilities=dict(experimentalApi=True)))
        call(None, "initialized", {})
        result = call(2, "mcpServerStatus/list", dict(serverName="codex_bridge", detail="toolsAndAuthOnly"))
        servers = [row for row in result["data"] if row["name"] == "codex_bridge"]
        assert len(servers) == 1 and set(servers[0]["tools"]) == NAMES, "Missing or duplicate tools"
        assert servers[0]["serverCapabilities"] is not None
    finally:
        proc.stdin.close()
        try:
            proc.wait(timeout=12)
        except sp.TimeoutExpired:
            proc.terminate()
            proc.wait(timeout=10)
            raise
        thread.join(3)
        proc.stdout.close()


def test(temp, windows_zip, plugin_zip, cli):
    env = environment(temp, cli)
    home = Path(env["CODEX_HOME"])
    config = home / "config.toml"
    config.write_text('model_reasoning_effort = "low"\n', encoding="utf8")
    folder = temp / "工作台 & 多字节"
    app = folder / "ChatContinue"
    script = temp / "插件 单独解压" / "codex-plugin"
    with ZipFile(windows_zip) as z:
        assert "ChatContinue/runtime/python.exe" in z.namelist() and z.testzip() is None
        z.extractall(folder)
    with ZipFile(plugin_zip) as z:
        z.extractall(script.parent)
    py = app / "runtime/python.exe"

    def manage(action, expected=0, bundled=False):
        wd = app / "codex-plugin" if bundled else script
        cmd = [str(py), "-I", "-B", "-X", "utf8", str(wd / "manage.py"), action, "--app", str(app)]
        r = sp.run(cmd, cwd=temp, env=env, capture_output=True, timeout=75)
        assert r.returncode == expected, (action, r.returncode, r.stdout[-320:].decode("utf8", "replace"))
        return r.stdout.decode("utf8")

    def menu(answer, bundled=False):
        wd = app / "codex-plugin" if bundled else script
        command = ["Bridge.cmd"] if bundled else ["Bridge.cmd", str(app / "ChatContinue.exe")]
        r = sp.run([env["COMSPEC"], "/d", "/c", *command], cwd=wd, env=env, capture_output=True,
                   input=(answer + "\r\n\r\n").encode(), timeout=75, creationflags=sp.CREATE_NO_WINDOW)
        assert r.returncode == 0, (r.returncode, r.stdout[-420:].decode("utf8", "replace"), r.stderr[:280])
        return r.stdout.decode("utf8")

    assert "尚未安装" in manage("status", 2)
    assert "插件已准备好" in menu("1")
    assert "尚未启用" in manage("status", 2)
    assert "插件已准备好" in manage("prepare")
    assert not tomllib.loads(config.read_text("utf8")).get("plugins")
    assert not (home / "plugins/cache/kedu-local").exists()
    assert "确认安装并启用" in menu("4\r\nN")
    assert "尚未启用" in manage("status", 2)
    assert "自检通过" in menu("4\r\nY")
    before = config.read_bytes()
    assert "自检通过" in manage("install") and before == config.read_bytes()
    assert "自检通过" in manage("status")
    assert not (home / "kedu-desktop").exists(), "Registration must leave desktop state untouched"
    local = home / "kedu-bridge-plugin"
    assert set(p.relative_to(local).as_posix() for p in local.rglob("*") if p.is_file()) == {
        ".agents/plugins/marketplace.json", "bridge/.codex-plugin/plugin.json", "bridge/.mcp.json",
        "bridge/mark.svg"}
    server = json.loads((local / "bridge/.mcp.json").read_bytes())["mcpServers"]["codex_bridge"]
    assert Path(server["command"]).samefile(py)
    assert server["env"] == {"CODEX_HOME": str(home)}
    assert Path(server["args"][-1]).samefile(app / "Codex Bridge/engine/mcp.py")
    print("PASS drop, install, status, idempotency, embedded runtime and matching profile", flush=True)
    discover(temp, cli, env)
    data = home / "kedu-desktop"
    assert data.is_dir() and not any((data / name).exists() for name in
        ("bindings.dpapi", "delivery.db", "reception.db", "planner/schedule.db"))
    assert not list(home.rglob("*.jsonl")), "Unexpected conversation data"
    print("PASS local Codex App Server discovered all four tools without a thread", flush=True)
    # Test files exist only in this fresh, isolated profile. Don't initialize the plugin again here.
    for name in ("bindings.dpapi", "reception.db", "planner/schedule.db"):
        marker = data / name
        marker.parent.mkdir(exist_ok=True)
        marker.write_bytes(b"preserve")
    assert "已移除" in menu("3\r\nY")
    assert "没有安装" in manage("remove")
    assert "尚未安装" in manage("status", 2)
    assert not local.exists()
    assert tomllib.loads(config.read_text("utf8"))["model_reasoning_effort"] == "low"
    for name in ("bindings.dpapi", "reception.db", "planner/schedule.db"):
        assert (data / name).read_bytes() == b"preserve"
    print("PASS removal preserved sample bindings, scheduling files and unrelated settings", flush=True)
    for snippet in ('[plugins."codex-bridge@legacy"]\nenabled=true', '[mcp_servers.codex_bridge]\ncommand="example"',
                    '[marketplaces.kedu-local]\nsource_type="local"\nsource="elsewhere"'):
        config.write_text(snippet, encoding="utf8")
        manage("install", 1)
        assert config.read_text("utf8") == snippet and not local.exists()
    print("PASS old plugin, manual MCP, occupied marketplace all left intact", flush=True)
    if (app / "codex-plugin/Bridge.cmd").exists():
        config.write_text("", encoding="utf8")
        def desktop(op, data=None, fail=False):
            code = ("import sys, runpy, json; "
                    "f=runpy.run_path(sys.argv[1])['plugin_request']; "
                    "r=f(sys.argv[2], json.loads(sys.argv[3])); print(json.dumps(r))")
            r = sp.run([str(py), "-I", "-B", "-X", "utf8", "-c", code, str(app/"Codex Bridge/Bridge.pyw"),
                        op, json.dumps(data or {})], env=env, cwd=temp, capture_output=True, timeout=60,
                       creationflags=sp.CREATE_NO_WINDOW)
            if fail:
                assert r.returncode != 0, op
                return
            assert not r.returncode, (op, r.stderr[-360:])
            return json.loads(r.stdout.splitlines()[-1])

        assert desktop("bridgeInfo")["state"] == "missing"
        desktop("bridgePrepare", {}, True)
        desktop("bridgePrepare", {"confirmed":1}, True)
        desktop("bridgePrepare", {"confirmed":True,"path":"C:"}, True)
        assert config.read_bytes() == b""
        assert desktop("bridgePrepare", {"confirmed":True})["state"] == "prepared"
        before = config.read_bytes()
        assert desktop("bridgeCheck")["state"] == "prepared"
        desktop("bridgeEnable", {}, True)
        assert config.read_bytes() == before and not tomllib.loads(before.decode()).get("plugins")
        r = desktop("bridgeEnable", {"confirmed":True})
        assert r["state"] == "enabled" and r["verified"]
        assert desktop("bridgeInfo")["state"] == "enabled"
        assert desktop("bridgeCheck")["verified"]
        assert "enabled = true" in config.read_text("utf8")
        # Simulate the user's switch in the disposable client, never force it back on.
        config.write_text(config.read_text("utf8").replace("enabled = true", "enabled = false"), "utf8")
        disabled = config.read_bytes()
        assert desktop("bridgeInfo")["state"] == "disabled"
        desktop("bridgeEnable", {"confirmed":True}, True)
        assert config.read_bytes() == disabled
        assert "已移除" in menu("3\r\nY", True)
        assert desktop("bridgeInfo")["state"] == "missing"
        assert "插件已准备好" in menu("1", True)
        assert "自检通过" in menu("4\r\nY", True)
        print("PASS desktop startup, explicit preparation, no implicit activation, enable, selftest, disabled and removed")
        assert "自检通过" in menu("2", True)
        assert "已移除" in menu("3\r\nY", True)
        print("PASS desktop-bundled double-click route")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("windows_zip", type=Path)
    parser.add_argument("plugin_zip", type=Path)
    parser.add_argument("--windows-sha256", required=True, help="SHA-256 of the reviewed Windows archive")
    args = parser.parse_args()
    if os.name != "nt" or not __debug__ or not shutil.which("codex.exe"):
        raise SystemExit("Requires Windows, local codex.exe and Python assertions")
    if hashlib.sha256(args.windows_zip.read_bytes()).hexdigest() != args.windows_sha256:
        raise SystemExit("Windows archive differs from the reviewed build")
    if args.plugin_zip.read_bytes() != bridge_addon.build(check_source.source()):
        raise SystemExit("Plugin archive differs from reviewed sources")
    cli = Path(shutil.which("codex.exe")).resolve()
    with tempfile.TemporaryDirectory(prefix="kedu-local-") as temp:
        test(Path(temp).resolve(), args.windows_zip, args.plugin_zip, cli)


if __name__ == "__main__":
    main()
