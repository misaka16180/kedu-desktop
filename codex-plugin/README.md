# 刻度 · Codex 桥接插件

让 Codex 在加载插件时接入刻度，查看本机消息桥的状态，让已指派的子代理领取消息、答复或按规则转交。**只看用量、在工作台发消息或安排续跑，无需安装插件。**

[下载插件 ZIP](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Codex-Bridge.zip) · [下载刻度及核对文件](https://misaka16180.github.io/kedu-desktop/#download) · [查看桥接引擎](https://github.com/misaka16180/kedu-desktop/blob/main/Codex%20Bridge/engine/mcp.py)

## 已有刻度 8.9 RC3

1. **保留现有工作台**。先把刻度放在准备长期使用的位置。无论从 GitHub 还是夸克下载，只要能打开同版的 **KEDU.exe**，就无需重装。已有可用的旧版 Bridge 或手动配置的 MCP 时，请跳到下面的「已有接入」。
2. **解压插件 ZIP**。在解压出的 `codex-plugin` 文件夹中双击 **Bridge.cmd**。如果弹出文件选择框，选平时使用的 **KEDU.exe**。也可以把这个 EXE 拖到 **Bridge.cmd** 上。无需管理员权限或另装 Python。
3. **核对两个目录**。窗口会显示工作台位置和 Codex 配置目录。确认无误后输入 **1** 回车。选错可以直接回车退出。请保留工作台目录，日后移动前先卸载插件。
4. **保存手头工作，重新打开 Codex**。到插件管理中查看本机来源 **刻度 KEDU** 下的 **刻度 · Codex Bridge**。已有会话可能需要重新打开才能看到新工具。加载时机由 Codex 决定。

> 第一次安装不会新增绑定、创建会话或发送测试消息。**如果之前启用了接入或排班，插件加载后可以恢复它们**。若暂时不希望投递，请先在刻度中暂停排班并停用相关入口。

## 怎么确认能用

- 再次打开 **Bridge.cmd → 2 检查**。它核对 Codex 登记的服务、运行目录和配置位置，并在临时空白配置中完成四个工具的自检。不会消耗模型额度。
- 要看当前会话是否加载，请在 Codex 中查看可用工具。`bridge_status` 查看接入状态，`bridge_settings` 打开刻度设置。**接口未启用**表示还没开启对应的本机接入。
- 子代理通过 `bridge_receive` 和 `bridge_decide` 处理分配给自己的消息。需要宿主提供会话身份，休眠中的子代理未必立即响应。桌面收件箱只支持答复。
- 外部程序要给已有主会话发消息，请在刻度的**外部接入**核对目标、按需授权。端口、权限和回执见[接入说明](https://github.com/misaka16180/kedu-desktop/blob/main/docs/bridge.md)。请勿把绑定密钥贴到聊天里。

## 已有接入

- 已安装旧版 **Codex Bridge** 或手动登记了同名服务，且使用正常，可以继续用。安装器遇到冲突会停止，不会替换原来的配置。
- 确需切换时，先核对正在投递的任务、绑定和排班，在 Codex 中停用重复插件。手动配置的服务请先备份并移除重复项。**不要用旧版清除数据的卸载脚本来切换**。本插件不会迁移旧数据。
- **卸载或移动**时，先在原目录打开 **Bridge.cmd → 3 卸载插件**，输入 **Y** 确认。只移除此插件和专用插件源，保留刻度的绑定、密钥、历史与排班。旧会话可能继续持有进程。要撤销访问，请在刻度中停用或移除相应入口。
- **已经移动了工作台**，可将新位置的 **KEDU.exe** 拖到同版 **Bridge.cmd**，先选 **3** 移除旧登记，再选 **1** 安装。若原程序已删除且没有可用副本，可按下方命令移除登记。请保留 Codex 配置目录。

## 给开发者

插件与工作台共用一份 [MCP 实现](https://github.com/misaka16180/kedu-desktop/blob/main/Codex%20Bridge/engine/mcp.py)。独立 ZIP 仅含开源的注册工具、清单模板、本文和 MIT 许可。使用 Windows x64 和支持 `codex plugin` 的 Codex CLI。构建后的源码目录也可使用以下命令。

```powershell
python -I -B -X utf8 .\codex-plugin\manage.py install
python -I -B -X utf8 .\codex-plugin\manage.py status
python -I -B -X utf8 .\codex-plugin\manage.py remove
```

安装器把 `marketplace.json`、`plugin.json`、`stdio.json` 渲染到本机的 `%CODEX_HOME%\kedu-bridge-plugin`。默认配置根目录为 `%USERPROFILE%\.codex`。安装时才填入本机的解释器和程序绝对路径。请勿分享生成的目录。源码仓库本身需要先构建，不能直接当作已安装的本机插件源。

安装和移除均通过 [Codex 插件命令](https://developers.openai.com/plugins/build/plugins) 完成。仅在原目录丢失且已确认来源为本插件时，才需要手动移除登记。

```powershell
codex plugin remove codex-bridge@kedu-local
codex plugin marketplace remove kedu-local
```
