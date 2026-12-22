"""Registration safety and rollback without a real CLI, user or service."""
from pathlib import Path
import importlib.util
import json
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("kedu_plugin_manager", ROOT / "codex-plugin/manage.py")
plugin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plugin)


class PluginManager(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="kedu-plugin-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.home = self.root / "config"
        self.home.mkdir()
        self.tool = self.app("包含 空格")
        self.cfg = self.home / "config.toml"

    def app(self, name):
        path = self.root / name
        for rel in ("runtime/python.exe", "runtime/pythonw.exe", "Codex Bridge/engine/mcp.py",
                    "Codex Bridge/Bridge.pyw", "Codex Bridge/desktop/BridgeDesk.exe",
                    "Codex Bridge/workbench/mark.svg"):
            f = path / rel
            f.parent.mkdir(exist_ok=True, parents=True)
            f.write_bytes(b"fixture")
        return plugin.Registration(path, self.home, self.root / "no-cli")

    def test_stages_only_approved_paths(self):
        self.cfg.write_text("# fixture", "utf8")
        files = self.tool.files()
        self.assertTrue(self.tool.stage(files))
        self.assertFalse(self.tool.stage(files))
        self.assertEqual(len(files), 4)
        self.assertNotIn("fixture", files[plugin.STDIO].decode())
        server = json.loads(files[plugin.STDIO])["mcpServers"][plugin.SERVER]
        self.assertEqual(server["env"], {"CODEX_HOME": str(self.home)})
        self.assertEqual(server["command"], str(self.tool.python))
        self.assertEqual(server["args"][-1], str(self.tool.engine / "mcp.py"))
        self.assertEqual(self.cfg.read_text("utf8"), "# fixture")

    def test_unrelated_plugin_and_manual_service(self):
        for cfg in ({"plugins": {"codex-bridge@legacy": {"enabled": True}}},
                    {"mcp_servers": {"codex_bridge": {}}},
                    {"mcp_servers": {"custom": {"args": [str(self.tool.engine / "mcp.py")]}}}):
            with self.assertRaises(plugin.Problem):
                self.tool.guard(cfg, False)
        with patch.object(self.tool, "call", return_value=[{"name": "codex_bridge"}]):
            with self.assertRaises(plugin.Problem):
                self.tool.guard({}, False)
        self.assertFalse(self.tool.market.exists())

    def test_previous_release_gets_upgrade_instructions_without_changes(self):
        files = self.tool.files()
        self.tool.stage(files)
        old = json.loads(files[plugin.MANIFEST])
        old["version"] = "0.0.1"
        (self.tool.market / plugin.MANIFEST).write_bytes(plugin.encode(old))
        self.cfg.write_text("[marketplaces.kedu-local]\nsource_type='local'\nsource="
                            + json.dumps(str(self.tool.market)) + "\n", "utf8")
        before = {n: (self.tool.market / n).read_bytes() for n in files}
        config = self.cfg.read_bytes()
        with patch.object(self.tool, "call") as cli:
            for op in (self.tool.snapshot, self.tool.remove, lambda: self.tool.stage(files)):
                with self.assertRaisesRegex(plugin.Problem, r"旧版.+Bridge[.]cmd.+3"):
                    op()
            cli.assert_not_called()
        self.assertEqual(self.cfg.read_bytes(), config)
        self.assertEqual(before, {n: (self.tool.market / n).read_bytes() for n in files})

    def test_never_overwrites_changed_files(self):
        files = self.tool.files()
        self.tool.stage(files)
        path = self.tool.market / plugin.STDIO
        obj = json.loads(path.read_bytes())
        obj["mcpServers"][plugin.SERVER]["args"].insert(0, "--changed")
        path.write_bytes(plugin.encode(obj))
        for attempt in (lambda: self.tool.stage(files), self.tool.remove):
            with self.assertRaises(plugin.Problem):
                attempt()
        self.assertEqual(json.loads(path.read_bytes()), obj)

    def test_moved_install_only_unlinks_owned_files(self):
        self.tool.stage(self.tool.files())
        extra = self.tool.market / "notes.md"
        extra.write_text("preserve", "utf8")
        moved = self.app("新位置")
        with self.assertRaises(plugin.Problem):
            moved.stage(moved.files())
        moved.remove()
        self.assertTrue((self.tool.engine / "mcp.py").exists())
        self.assertTrue((moved.engine / "mcp.py").exists())
        self.assertEqual(extra.read_text("utf8"), "preserve")

    def test_conflicting_marketplace_stops_before_cli(self):
        self.cfg.write_text('[marketplaces.kedu-local]\nsource_type="local"\nsource="elsewhere"\n', "utf8")
        with patch.object(self.tool, "call") as call, self.assertRaises(plugin.Problem):
            self.tool.install()
        call.assert_not_called()

    def simulate_interrupted_add(self, installed):
        def cli(*args):
            if args == ("mcp", "list"):
                return []
            if args[:3] == ("plugin", "marketplace", "add"):
                self.cfg.write_text("[marketplaces.kedu-local]\nsource_type='local'\nsource="
                                    + json.dumps(str(self.tool.market)) + "\n", "utf8")
                return dict(marketplaceName=plugin.MARKET, installedRoot=str(self.tool.market), alreadyAdded=False)
            if args == ("plugin", "add", plugin.PLUGIN):
                if installed:
                    with self.cfg.open("a", encoding="utf8") as f:
                        f.write('[plugins."codex-bridge@kedu-local"]\nenabled=true\n')
                raise plugin.Problem("interrupted")
            self.assertEqual(args, ("plugin", "marketplace", "remove", plugin.MARKET))
            self.assertFalse(installed)
            self.cfg.write_text("", "utf8")
            return {}
        with patch.object(self.tool, "call", side_effect=cli), patch.object(self.tool, "check_engine"):
            with self.assertRaisesRegex(plugin.Problem, "interrupted"):
                self.tool.install()
        self.assertEqual(self.tool.market.exists(), installed)
        self.assertEqual(self.tool.state()[1:], (installed, installed))

    def test_no_registration_rolls_back_new_source(self):
        self.simulate_interrupted_add(False)

    def test_lost_success_response_keeps_registration(self):
        self.simulate_interrupted_add(True)

    def test_first_launch_is_read_only(self):
        with patch.object(self.tool, "call") as call:
            self.assertEqual(self.tool.snapshot(), "missing")
            self.assertFalse(self.cfg.exists())
            self.assertFalse(self.tool.market.exists())
            self.cfg.write_text('[plugins."codex-bridge@old"]\nenabled=true\n', "utf8")
            with self.assertRaisesRegex(plugin.Problem, "其他 Codex Bridge"):
                self.tool.snapshot()
            call.assert_not_called()

    def test_stale_or_modified_cache_is_not_enabled(self):
        files = self.tool.files()
        self.tool.stage(files)
        self.cfg.write_text("[marketplaces.kedu-local]\nsource_type='local'\nsource="
                            + json.dumps(str(self.tool.market)) + "\n", "utf8")
        self.assertEqual(self.tool.snapshot(), "prepared")
        with self.cfg.open("a", encoding="utf8") as f:
            f.write('[plugins."codex-bridge@kedu-local"]\nenabled=true\n')
        with self.assertRaisesRegex(plugin.Problem, "缓存"):
            self.tool.snapshot()
        version = json.loads(files[plugin.MANIFEST])["version"]
        cache = self.home / "plugins/cache/kedu-local/codex-bridge" / version
        for filename in (plugin.MANIFEST, plugin.STDIO, plugin.LOGO):
            path = cache / Path(filename).relative_to("bridge")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(files[filename])
        self.assertEqual(self.tool.snapshot(), "enabled")
        (cache / ".mcp.json").write_bytes(b"{}")
        with self.assertRaisesRegex(plugin.Problem, "缓存"):
            self.tool.snapshot()
