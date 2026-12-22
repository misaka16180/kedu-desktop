# ChatContinue 的 Bridge 接口

Bridge 是 ChatContinue 连接已有会话和代理收件箱的组件。会话名称可以重复，启用前请在工作台核对会话 ID 和工作目录。

## Codex 桥接插件

**每个 RC5 桌面包都附带插件。** 在 **续跑中心 → 配置 Bridge 插件** 可以查看本机状态。若使用源码版，请先构建，再到生成的 ChatContinue 目录操作。

| 想做什么 | 需要什么 |
| --- | --- |
| 主会话因额度或网络中断后继续 | 在 ChatContinue 保存续跑规则，确认后台监听。无需注册插件。 |
| 让外部程序给已有主会话发消息 | 在工作台按目标开启接入，保持工作台或已加载的桥接服务可用。 |
| 让 Codex 加载消息桥、让已指派的子代理领取和回复消息 | 安装本插件，或使用下方的手动 MCP 配置，二选一。 |

### 让 Codex 加载插件

1. **准备**　固定工作台位置。点「自动准备插件」，核对目录后确认。插件源会添加到 Codex，等待你手动启用。

   ![工作台中检测到未安装](bridge-guide.png)

2. **启用**　打开 Codex 的「插件」，在「ChatContinue · 本机」找到「ChatContinue Bridge」并安装。也可以在 ChatContinue 里点「手动安装并启用」，核对后确认。任选一种。加载后可能恢复已开启的排班和接入。

   ![两种手动启用方式](bridge-activate.png)

3. **核对**　回到 ChatContinue，点「重新检测」或「运行自检」。如已停用，请在 Codex 的「插件 → 已安装」打开开关。旧会话未加载工具时，保存手头工作再重开 Codex。

   ![在空白配置中检查工具](bridge-verified.png)

也可在 **codex-plugin → Bridge.cmd** 手动操作。选 **1** 只准备，选 **4** 再输入 **Y** 安装并启用，选 **2** 检查。已有可用插件无需重复安装。

[插件配置图解](https://misaka16180.github.io/kedu-desktop/guide.html#bridge-1) · [安装、检查与卸载](../codex-plugin/README.md) · [查看 MCP 源码](https://github.com/misaka16180/kedu-desktop/blob/main/Codex%20Bridge/engine/mcp.py)

**单独补齐文件**　下载 [RC5 插件 ZIP](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Bridge.zip)，在[官网核对](https://misaka16180.github.io/kedu-desktop/#verify)或使用[校验清单](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/SHA256SUMS.txt)。单独安装时请选同版本的 ChatContinue.exe。旧版使用[对应版本的发行附件](https://github.com/misaka16180/kedu-desktop/releases)。

## 按需要授权

| 对象 | 本机地址前缀 | 可用范围 |
| --- | --- | --- |
| 已有主会话 | `http://127.0.0.1:18791/v1/targets/{alias}` | 发送、读取本次回复或授权的历史 |
| 代理接待 | `http://127.0.0.1:18792/v1/agents/{alias}` | 文本提问与本次回执，不能读取会话历史 |

两个入口分别在「外部接入」中管理。默认无需开启。在授权的电脑上使用回环地址，不要把接口映射到公网。旧版可能已占用端口，勿关闭未知服务或把真实密钥交给未经核实的进程。

若只需检查已有授权，可以在项目根目录运行随附客户程序。将 `main` 换成自己设置的别名。在受信任的本机终端按提示输入密钥。不要把密钥写入命令、仓库、截图或聊天。

```powershell
python -I -B -X utf8 ".\Codex Bridge\engine\send.py" main --check
```

- `GET /check` 验证绑定与权限，不发测试消息。当前版本不保证提供可与期望 ID 比对的主会话标识，也无法保证模型可运行。必须精确验证目标的应用应在证据不足时停止。
- `POST /messages` 接收唯一的 UUID 格式 `requestId` 和 `text`。主会话也支持结构化 `input`。此操作可能消耗额度和调用工具。
- `GET /messages/{requestId}?waitSeconds=20` 查询同一次投递。发生超时或断线时保留原编号查询，不要换新编号重复发送。终态与外部业务是否完成应分开判断。
- 已授权完整历史的主会话可使用 `GET /history`。只需结果时请选择更小的权限。接入网页需要历史权限。

绝对不要把外部消息自动视为操作授权。接待规则可先在「本机试算」中检查。外部接待转交父会话可能触发后续工具操作，桌面子代理收件箱只处理回复。休眠代理不能保证立即处理。

## 手动配置本机 MCP 服务

已安装桥接插件时，请跳过这一节。构建成功或解压免安装包后，可将下列程序与参数交给支持 stdio 的本机 MCP 客户端。两处程序位置都应换成本机绝对路径。

| 字段 | 值 |
| --- | --- |
| 可执行文件 | 源码版使用本机 Python 解释器，免安装版使用包内 `runtime\python.exe` |
| 参数，按顺序逐项传入 | `-I`、`-B`、`-X`、`utf8`、项目中的 `Codex Bridge\engine\mcp.py` 绝对路径 |
| 环境 | 与桌面版相同的 `CODEX_HOME`，或两端都使用默认配置 |

- `bridge_status` 读取本机接入状态。`bridge_settings` 打开设置窗口。
- `bridge_receive` 与 `bridge_decide` 仅供被指派的代理使用，依赖宿主传递的会话身份和本机绑定。客户端自行填入请求正文的目标 ID 不能代替宿主身份。不要把此 stdio 服务开放给不受信任的客户端。
- 加载服务会读取同一配置并可恢复已启用的接入及排班。卸载时先关闭入口、核查待办，再从宿主移除 MCP 配置。退出单个窗口不会撤销密钥。
