# ChatContinue Bridge · Codex 桥接插件

**ChatContinue 已附带这套插件。** 如果只想让 Codex 在额度或网络恢复后自动继续，打开 ChatContinue 的 **续跑中心**，按[续跑指南](https://misaka16180.github.io/kedu-desktop/guide.html#resume-1)设置即可。

要让 Codex 加载消息桥，或让已分配的子代理领取消息、答复或按规则转交，请安装 Bridge。安装后仍需单独选择会话和授权范围。

[插件图解](https://misaka16180.github.io/kedu-desktop/guide.html#bridge-1) · [下载含插件的完整工作台](https://misaka16180.github.io/kedu-desktop/#download) · [单独下载 RC5 插件](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Bridge.zip) · [桥接引擎源码](https://github.com/misaka16180/kedu-desktop/blob/main/Codex%20Bridge/engine/mcp.py)

## 安装和启用

Windows 免安装包和源码构建结果都带插件。先把程序放在固定位置，在 **续跑中心 → 配置 Bridge 插件** 查看检测结果。只要本机已经有能用的旧插件或手动 MCP 接入，就不必再装一份。

### 从 ChatContinue 安装

1. **准备插件**　看到「未安装」时，点 **自动准备插件**，核对工作台位置和 Codex 配置目录，选 **确认准备**。ChatContinue 会用临时空白配置自检，再向 Codex 添加本机插件源。此时插件尚未启用。
2. **手动启用**　打开 **Codex → 插件**，在 **ChatContinue · 本机** 找到 **ChatContinue Bridge**，安装并确认开关已打开。也可以留在 ChatContinue，点 **手动安装并启用 → 确认安装并启用**。两种方式选一种即可。
3. **核对工具**　回到 ChatContinue，点 **重新检测** 或 **运行自检**。自检通过后，可在「子代理」查看收件箱，在「外部接入」选择具体目标和权限。

[在线演练](https://misaka16180.github.io/kedu-desktop/try.html#settings)使用虚构数据，刷新即可重来。

> **安装和启用的区别**　准备只会添加本机插件源。在本版测试的 Codex CLI 中，执行安装命令会同时启用插件，所以最后一步需要你手动确认。加载后可以恢复你原先开启的接入和排班。暂时不希望投递时，请先在 ChatContinue 中暂停排班并停用相关入口。安装不会新增绑定或发送测试消息。

### 已安装之前版本的插件

如果提示「插件与当前工作台不匹配」，先核对是否移动过程序或更新过版本。**仍有可用接入时无需重复安装。** 想改用新版时，先打开**旧程序目录**的 `codex-plugin\Bridge.cmd`，选 **3** 再输入 **Y**。回到新版，按上面的步骤准备、启用并自检。原授权和排班保留。

如果不能确认插件来源，先在 Codex 检查已安装的插件和接入，勿删除整个配置目录。插件显示名是 **ChatContinue Bridge**，内部标识仍为 `codex-bridge@kedu-local`。

### 用脚本手动安装

进入 **ChatContinue → codex-plugin**，双击 **Bridge.cmd**。如果使用单独的插件 ZIP，先全部解压，再按提示选择同版的 **ChatContinue.exe**。核对显示的两个目录。选错时直接回车退出。

| 输入 | 作用 |
| --- | --- |
| **1** | 准备本机插件源。下一步到 Codex 手动安装并启用。 |
| **2** | 检查登记。已启用时验证服务位置并在空白配置中自检。 |
| **3**，再输入 **Y** | 移除此插件和专用插件源，保留授权和排班。 |
| **4**，再输入 **Y** | 通过 Codex 安装并启用。可直接选此项，不用先选 1。 |

## 检测结果怎么读

| 看到的状态 | 下一步 |
| --- | --- |
| 未安装 | 需要收件时再准备。点「暂不安装」后仍可从设置进入。 |
| 待手动启用 | 本机插件源已就绪。还要手动安装并启用。 |
| 已停用 | 在 Codex 的「插件 → 已安装」中打开开关。ChatContinue 不会擅自打开。 |
| 已启用 | 已核对配置和本机插件文件。点「运行自检」检查服务和四个工具。 |
| 自检通过 | 本机登记和独立测试通过。请在当前 Codex 会话的可用工具中确认是否加载。 |
| 需核对 | 可能已配置其他版本、手动服务或旧目录。先核对来源，避免重复安装。 |

回到 ChatContinue 会再次读取本机配置。若原会话仍看不到工具，保存手头工作，再重新打开 Codex。会话加载时机由 Codex 决定。

- `bridge_status` 查看本机接入状态，`bridge_settings` 打开 ChatContinue 设置。**接口未启用**表示还没开启相应的本机接入。
- 子代理通过 `bridge_receive` 和 `bridge_decide` 处理分配给自己的消息。需要宿主提供会话身份，休眠中的子代理未必立即响应。桌面收件箱只支持答复。
- 外部程序要给已有主会话发消息，请在 ChatContinue 的 **外部接入** 核对目标、按需授权。端口、权限和回执见[接入说明](https://github.com/misaka16180/kedu-desktop/blob/main/docs/bridge.md)。请勿把绑定密钥贴到聊天里。

## 已有接入

- 已安装旧版 **Codex Bridge** 或手动登记了同名服务，且使用正常，可以继续用。安装器遇到冲突会停止，不会替换原来的配置。
- 确需切换时，先核对正在投递的任务、绑定和排班，在 Codex 中停用重复插件。手动配置的服务请先备份并移除重复项。**不要用旧版清除数据的卸载脚本来切换**。本插件不会迁移旧数据。
- **卸载或移动**时，先在原目录打开 **Bridge.cmd → 3 卸载插件**，输入 **Y** 确认。只移除此插件和专用插件源，保留 ChatContinue 的绑定、密钥、历史与排班。旧会话可能继续持有进程。要撤销访问，请在 ChatContinue 中停用或移除相应入口。
- **已经移动了工作台**，可将新位置的 **ChatContinue.exe** 拖到同版 **Bridge.cmd**，先选 **3** 移除旧登记，再选 **1** 安装。若原程序已删除且没有可用副本，可按下方命令移除登记。请保留 Codex 配置目录。

## 给开发者

插件与工作台共用一份 [MCP 实现](https://github.com/misaka16180/kedu-desktop/blob/main/Codex%20Bridge/engine/mcp.py)。独立 ZIP 仅含开源的注册工具、清单模板、本文和 MIT 许可。使用 Windows x64 和支持 `codex plugin` 的 Codex CLI。构建后的源码目录也可使用以下命令。

```powershell
# 只准备本机插件源。若在 Codex 中手动启用，可跳过下一条 install。
python -I -B -X utf8 .\codex-plugin\manage.py prepare
# 安装时会同时启用，请确认后执行。
python -I -B -X utf8 .\codex-plugin\manage.py install
python -I -B -X utf8 .\codex-plugin\manage.py status
python -I -B -X utf8 .\codex-plugin\manage.py remove
```

安装器把 `marketplace.json`、`plugin.json`、`stdio.json` 渲染到本机的 `%CODEX_HOME%\kedu-bridge-plugin`。默认配置根目录为 `%USERPROFILE%\.codex`。安装时才填入本机的解释器和程序绝对路径。请勿分享生成的目录。源码仓库本身需要先构建，不能直接当作已安装的本机插件源。

本机插件源使用 [Codex 插件源命令](https://developers.openai.com/plugins/build/plugins) 登记。也可以在 [Codex 插件页](https://learn.chatgpt.com/docs/plugins) 手动安装。仅在原目录丢失且已确认来源为本插件时，才需要手动移除登记。

```powershell
codex plugin remove codex-bridge@kedu-local
codex plugin marketplace remove kedu-local
```
