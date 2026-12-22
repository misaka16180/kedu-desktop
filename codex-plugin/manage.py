"""Optional Windows Codex plugin for ChatContinue. Registration uses only the Codex CLI."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import tomllib

HERE = Path(__file__).resolve().parent
MARKET = "kedu-local"
PLUGIN = "codex-bridge@" + MARKET
SERVER = "codex_bridge"
TOOLS = {"bridge_status", "bridge_settings", "bridge_receive", "bridge_decide"}
CATALOG = ".agents/plugins/marketplace.json"
MANIFEST = "bridge/.codex-plugin/plugin.json"
STDIO = "bridge/.mcp.json"
LOGO = "bridge/mark.svg"


class Problem(Exception):
    pass


def check(ok, message):
    if not ok:
        raise Problem(message)


def encode(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def same(a, b):
    # Codex can persist an extended-length Windows path or use a short-name alias.
    try:
        return bool(a) and Path(a).is_absolute() and Path(a).samefile(b)
    except OSError:
        return False


def clean_env(home):
    env = dict(os.environ, CODEX_HOME=str(home))
    for key in ("CODEX_THREAD_ID", "CODEX_TURN_ID", "CODEX_BRIDGE_TOKEN", "OPENAI_API_KEY",
                "GH_TOKEN", "GITHUB_TOKEN", "PYTHONHOME", "PYTHONPATH"):
        env.pop(key, None)
    return env


def codex_exe():
    local = os.getenv("LOCALAPPDATA")
    if local:
        base = Path(local) / "OpenAI" / "Codex" / "bin"
        found = [p for p in base.glob("*/codex.exe") if p.is_file()]
        if found:
            return max(found, key=lambda p: p.stat().st_mtime_ns)
    for folder in os.get_exec_path():
        if folder and Path(folder).is_absolute() and Path(folder).resolve() != Path.cwd():
            path = Path(folder) / "codex.exe"
            if path.is_file():
                return path
    raise Problem("找不到 codex.exe。请先打开 Codex 桌面版，或将 Codex CLI 加入 PATH。")


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def regular(path):
    # Don't follow a link in the generated marketplace, including Windows junctions.
    return not path.is_symlink() and not (
        getattr(path.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


class Registration:
    def __init__(self, app, home, cli):
        self.app = app.resolve()
        self.home = home.resolve()
        self.cli = cli
        self.market = self.home / "kedu-bridge-plugin"
        self.engine = self.app / "Codex Bridge" / "engine"
        runtime = self.app / "runtime" / "python.exe"
        self.python = runtime if runtime.is_file() else Path(sys.executable).resolve().with_name("python.exe")
        self.timeout = 40

    def files(self):
        """Only these four files belong in the local marketplace. Never copy an app/profile."""
        entry = self.engine / "mcp.py"
        check(entry.is_file() and (self.engine.parent / "Bridge.pyw").is_file()
              and (self.engine.parent / "desktop" / "BridgeDesk.exe").is_file()
              and self.python.with_name("pythonw.exe").is_file(),
              "找不到完整的 ChatContinue 工作台。请将 codex-plugin 文件夹放在 ChatContinue.exe 旁，源码版请先构建。")
        catalog, manifest, config = (read(HERE / n) for n in ("marketplace.json", "plugin.json", "stdio.json"))
        check(catalog["name"] == MARKET and manifest["name"] + "@" + MARKET == PLUGIN
              and catalog["plugins"][0]["source"] == {"source": "local", "path": "./bridge"}
              and manifest["mcpServers"] == "./.mcp.json", "插件清单不匹配，请重新解压插件。")
        server = config["mcpServers"][SERVER]
        server.update(command=str(self.python), cwd=str(self.engine), env={"CODEX_HOME": str(self.home)})
        server["args"][-1] = str(entry)
        return {CATALOG: encode(catalog), MANIFEST: encode(manifest), STDIO: encode(config),
                LOGO: (self.engine.parent / "workbench" / "mark.svg").read_bytes()}

    def call(self, *args):
        try:
            process = subprocess.run(
                [str(self.cli), *args, "--json"], env=clean_env(self.home), cwd=self.home,
                capture_output=True, timeout=self.timeout, creationflags=subprocess.CREATE_NO_WINDOW,
            )
        except subprocess.TimeoutExpired:
            raise Problem("Codex 未及时返回，结果待确认。请先选「检查」，不要重复安装。") from None
        # CLI output can include configuration belonging to other services. Never echo it.
        check(process.returncode == 0, "Codex 未完成 " + " ".join(args[:2])
              + "。请确认 CLI 支持插件、配置可写，再选「检查」。")
        return json.loads(process.stdout)

    def state(self):
        """Observe registration separately from a running conversation or an HTTP port."""
        path = self.home / "config.toml"
        cfg = tomllib.loads(path.read_text("utf-8-sig")) if path.exists() else {}
        plugins = cfg.get("plugins", {})
        market = cfg.get("marketplaces", {}).get(MARKET)
        if market is not None:
            check(market.get("source_type") == "local" and same(market.get("source"), self.market),
                  "同名插件源来自其他目录，已停止。请在 Codex 的插件管理中核对来源。")
        return cfg, market is not None, PLUGIN in plugins

    def guard_local(self, cfg):
        for key, plugin in cfg.get("plugins", {}).items():
            if key != PLUGIN and key.split("@")[0] in ("codex-bridge", "kedu-bridge") and plugin.get("enabled", True):
                raise Problem("已启用其他 Codex Bridge 插件。若现有桥接可用，无需补装。"
                              "如需切换，请先在 Codex 里停用原插件并核对排班和授权。")
        for name, conf in cfg.get("mcp_servers", {}).items():
            if name.lower().replace("-", "_") == SERVER or (
                conf.get("enabled", True) and any(str(a).replace("\\", "/").lower().endswith(
                    "/codex bridge/engine/mcp.py") for a in conf.get("args", []))
            ):
                raise Problem("已有手动配置的 Bridge 服务。请保留现有接入，或先在 Codex 中处理重复配置。")

    def guard(self, cfg, installed):
        self.guard_local(cfg)
        servers = self.call("mcp", "list")
        rows = [row for row in servers if row.get("name") == SERVER]
        check(not rows or (installed and len(rows) == 1), "已有同名 MCP 服务，未覆盖。请核对现有插件及手动配置。")
        if rows:
            actual = rows[0].get("transport", {})
            wanted = json.loads(self.files()[STDIO])["mcpServers"][SERVER]
            check(actual.get("type") == "stdio" and same(actual.get("command"), self.python)
                  and actual.get("args") == wanted["args"] and same(actual.get("cwd"), self.engine)
                  and actual.get("env") == wanted["env"],
                  "已登记的 Bridge 指向其他程序。若已移动工作台，请先选「卸载」再安装。")
        return bool(rows and rows[0].get("enabled"))

    def snapshot(self):
        """No CLI, process probe, model, secrets or writes during workbench startup."""
        cfg, registered, installed = self.state()
        self.guard_local(cfg)
        files = self.files()
        if not registered and not installed:
            if self.market.exists() or self.market.is_symlink():
                self.verify_folder(files)
            return "missing"
        check(registered, "插件登记存在，但找不到本机插件源。请先核对 Codex 中的安装来源。")
        self.verify_folder(files)
        if not installed:
            return "prepared"
        version = read(HERE / "plugin.json")["version"]
        check(len(version) < 60 and all(c in "0123456789.-rc" for c in version)
              and version[0].isdigit() and version[-1].isdigit(), "插件版本异常，请重新解压 ChatContinue。")
        cache = self.home / "plugins" / "cache" / MARKET / "codex-bridge" / version
        for name in (MANIFEST, STDIO, LOGO):
            path = cache / Path(name).relative_to("bridge")
            check(path.is_file() and path.resolve() == path and path.read_bytes() == files[name],
                  "Codex 的插件缓存与本版不符。请核对版本与工作台位置，勿重复安装。")
        enabled = cfg["plugins"][PLUGIN].get("enabled")
        check(type(enabled) is bool, "请在 Codex 的已安装插件中确认 Bridge 的开关状态。")
        return "enabled" if enabled else "disabled"

    def verify_available(self):
        rows = self.call("plugin", "list", "--marketplace", MARKET, "--available").get("available", [])
        check(any(row.get("pluginId") == PLUGIN and row.get("installed") is False
                  and row.get("version") == read(HERE / "plugin.json")["version"]
                  and same(row.get("source", {}).get("path"), self.market / "bridge") for row in rows),
              "已登记插件源，但 Codex 尚未列出此版本。请核对 Codex 版本并重新检查。")

    def verify_folder(self, files, *, removing=False):
        check(self.market.is_dir() and regular(self.market), "插件源目录异常，已停止。请检查本机插件目录。")
        for name, data in files.items():
            path = self.market
            for part in Path(name).parts:
                path /= part
                check(path.exists() and regular(path), "本机插件源不完整或含有链接。未覆盖文件，请核对安装说明。")
            check(path.is_file(), "本机插件源包含异常目录，未改动。")
            actual = path.read_bytes()
            if removing and name == STDIO and actual != data:
                # A moved application can remove its old registration. Never execute or
                # delete a path read from that registration. Only three path fields may differ.
                saved = json.loads(actual)["mcpServers"][SERVER]
                engine = Path(saved["cwd"])
                py = Path(saved["command"])
                check(engine.is_absolute() and engine.name == "engine" and engine.parent.name == "Codex Bridge"
                      and py.is_absolute() and py.name.lower() == "python.exe", "未识别原登记路径。")
                previous = json.loads(data)
                old = previous["mcpServers"][SERVER]
                old.update(cwd=str(engine), command=str(py))
                old["args"][-1] = str(engine / "mcp.py")
                data = encode(previous)
            check(actual == data,
                  "插件与当前工作台不匹配。升级时请先用旧版 codex-plugin 中的 Bridge.cmd 选 3 卸载原插件，再回到新版准备并启用。绑定和排班会保留。")

    def stage(self, files):
        if self.market.exists():
            self.verify_folder(files)
            return False
        with tempfile.TemporaryDirectory(prefix="kedu-stage-", dir=self.home) as tmp:
            folder = Path(tmp) / "market"
            for name, data in files.items():
                dest = folder / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(data)
            folder.rename(self.market)
        return True

    def clear(self, files, *, removing=False):
        self.verify_folder(files, removing=removing)
        for name in files:
            (self.market / name).unlink()
        for name in ("bridge/.codex-plugin", "bridge", ".agents/plugins", ".agents", "."):
            try:
                (self.market / name).rmdir()
            except OSError:
                # Keep unexpected files and their parent directories.
                pass

    def check_engine(self):
        """Exercise the published entry point only in an empty temporary profile."""
        spec = json.loads(self.files()[STDIO])["mcpServers"][SERVER]
        requests = [
            {"id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25",
             "clientInfo": {"name": "kedu-check", "version": "1"}, "capabilities": {}}},
            {"method": "notifications/initialized"},
            {"id": 2, "method": "tools/list"},
            {"id": 3, "method": "ping"},
        ]
        data = b"".join((json.dumps({"jsonrpc": "2.0", **r}) + "\n").encode() for r in requests)
        with tempfile.TemporaryDirectory(prefix="kedu-check-") as temp:
            r = subprocess.run([spec["command"], *spec["args"]], cwd=self.engine, env=clean_env(temp),
                               input=data, capture_output=True, timeout=20, creationflags=subprocess.CREATE_NO_WINDOW)
        check(r.returncode == 0, "插件自检未通过。请核对 ChatContinue 目录和运行环境。")
        reply = {obj["id"]: obj.get("result") for obj in map(json.loads, r.stdout.splitlines())}
        check(reply[1]["serverInfo"]["name"] == "codex-bridge" and
              reply[1]["serverInfo"]["version"] == read(HERE / "plugin.json")["version"]
              and {item["name"] for item in reply[2]["tools"]} == TOOLS and reply[3] == {},
              "工具列表或版本不匹配。请使用对应版本的 ChatContinue 和插件。")

    def status(self):
        cfg, registered, installed = self.state()
        ready = self.guard(cfg, installed)
        if not installed and not registered:
            print("尚未安装本插件。")
            return False
        self.verify_folder(self.files())
        if not installed:
            print("插件已准备，尚未启用。请在 Codex → 插件中选择「ChatContinue Bridge」安装，或在脚本中选 4 并确认。")
            return False
        check(registered, "插件源缺失，请先在 Codex 里核对安装状态。")
        check(cfg["plugins"][PLUGIN].get("enabled") is True,
              "插件已安装，当前已停用。如需使用，请在 Codex 的插件管理中启用。")
        check(ready, "插件已登记，Codex 尚未识别对应服务。请检查 CLI 和插件设置。")
        self.check_engine()
        print("Codex 已登记并启用插件。独立自检通过，4 个工具可用。")
        print("本次检查使用空白配置。现有会话的加载情况和外部接入状态请分别在 Codex、ChatContinue 中确认。")
        return True

    def install(self, *, source_only=False):
        cfg, registered, installed = self.state()
        if installed:
            self.status()
            return
        self.guard(cfg, False)
        self.check_engine()
        files = self.files()
        created = self.stage(files)
        added = False
        try:
            if not registered:
                result = self.call("plugin", "marketplace", "add", str(self.market))
                check(result.get("marketplaceName") == MARKET and same(result.get("installedRoot"), self.market),
                      "注册的插件源与预期不一致，未继续安装。")
                added = result.get("alreadyAdded") is False
            if source_only:
                self.verify_available()
                check(self.snapshot() == "prepared", "安装状态已变化，请重新检查。")
                print("插件已准备好，自检通过。请在 Codex → 插件 → ChatContinue · 本机中手动安装并启用。")
                print("若找不到插件，可再次打开此脚本，选 4 并确认安装和启用。")
                return
            result = self.call("plugin", "add", PLUGIN)
            check(result.get("pluginId") == PLUGIN and same(result.get("installedPath"),
                  self.home / "plugins" / "cache" / MARKET / "codex-bridge" / read(HERE / "plugin.json")["version"]),
                  "Codex 返回的插件或版本不符，请先检查。")
            check(self.status(), "安装状态待确认，请先检查。")
        except (Problem, OSError, ValueError, KeyError):
            # Roll back only a new, verified source with no plugin entry. An interrupted
            # add can already have succeeded. Never remove a previous registration.
            _, live, installed = self.state()
            if not installed and not (source_only and live):
                if added and live:
                    self.call("plugin", "marketplace", "remove", MARKET)
                if created and not any(self.state()[1:]):
                    self.clear(files)
            raise
        print("请保存当前工作，在方便时重新打开 Codex。插件不会替你新增绑定或打开外部接入。")

    def remove(self):
        _, registered, installed = self.state()
        if not registered and not installed and not self.market.exists():
            print("当前配置没有安装本插件。")
            return
        files = self.files()
        self.verify_folder(files, removing=True)
        if installed:
            result = self.call("plugin", "remove", PLUGIN)
            check(result.get("pluginId") == PLUGIN and not self.state()[2], "卸载结果待确认，请先检查。")
        if registered:
            self.call("plugin", "marketplace", "remove", MARKET)
        check(not any(self.state()[1:]), "插件源仍在，请重新检查。")
        self.clear(files, removing=True)
        print("已移除 ChatContinue 插件和本机插件源。绑定、密钥和排班均保留。")
        print("已运行的会话可能仍在使用插件。停止投递请在 ChatContinue 中暂停排班并停用外部接入。")


def desktop(action, home):
    """The caller supplies no command, target, profile or path via the UI."""
    check(action in ("bridgeInfo", "bridgePrepare", "bridgeEnable", "bridgeCheck"), "未知的插件操作。")
    check(home.is_absolute() and home.is_dir(), "请先启动 Codex 并核对配置目录。")
    try:
        cli = codex_exe()
    except Problem:
        cli = None
    tool = Registration(HERE.parent, home, cli)
    tool.timeout = 8
    state = tool.snapshot()
    if action != "bridgeInfo":
        check(cli, "未找到 codex.exe。请先启动 Codex，或检查 Codex CLI 是否可用。")
    verified = False
    if action == "bridgePrepare":
        check(state == "missing", "插件状态已改变，请先重新检测。")
        tool.install(source_only=True)
        state = tool.snapshot()
    elif action == "bridgeEnable":
        check(state == "prepared", "请先完成准备，并检查 Codex 是否已安装插件。")
        tool.install()
        state = tool.snapshot()
        check(state == "enabled", "安装结果待确认，请重新检测。")
        verified = True
    elif action == "bridgeCheck":
        if state == "enabled":
            verified = tool.status()
        elif state == "prepared":
            tool.verify_available()
        state = tool.snapshot()
    return dict(state=state, verified=verified and state == "enabled", hasCli=bool(cli),
                version=read(HERE / "plugin.json")["version"], app=str(tool.app), home=str(tool.home))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", choices=["prepare", "install", "status", "remove"])
    parser.add_argument("--app", type=Path, default=HERE.parent, help="Folder containing ChatContinue.exe")
    args = parser.parse_args()
    action = args.action
    raw = os.getenv("CODEX_HOME")
    home = Path(raw) if raw else Path.home() / ".codex"
    check(home.is_absolute() and home.is_dir(), "请先启动 Codex 完成初始化，并检查 CODEX_HOME。")
    tool = Registration(args.app, home, codex_exe())
    print("\nChatContinue Bridge · Codex 桥接插件\n")
    print("工作台    ", tool.app)
    print("Codex 配置", tool.home)
    if not action:
        print("\n1  准备插件（不启用）    2  检查    3  卸载    4  安装并启用    回车退出")
        print("安装后，Codex 加载插件时可恢复已启用的接入和排班。请先核对上面的目录。")
        choice = input("\n请选择  ").strip()
        if not choice:
            return 0
        action = {"1": "prepare", "2": "status", "3": "remove", "4": "install"}.get(choice)
        check(action, "请选择 1、2、3 或 4。")
        if action == "install":
            print("Codex 会安装并启用 Bridge。加载后可以恢复你已经开启的接入和排班。")
            if input("确认安装并启用？输入 Y 继续  ").strip().lower() != "y":
                return 0
        if action == "remove":
            print("只移除本插件，不撤销授权、不暂停排班。")
            if input("确认卸载？输入 Y 继续  ").strip().lower() != "y":
                return 0
    print("\n正在处理…", flush=True)
    if action == "status":
        return 0 if tool.status() else 2
    if action == "prepare":
        tool.install(source_only=True)
    else:
        getattr(tool, action)()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Problem as exc:
        print("\n" + str(exc))
    except (OSError, ValueError, KeyError, TypeError, AttributeError, IndexError, subprocess.TimeoutExpired):
        print("\n操作未能确认。请检查文件和 Codex 配置，先用「检查」核对结果。")
    except (EOFError, KeyboardInterrupt):
        print("\n操作已中断。请先检查安装状态。")
    sys.exit(1)
