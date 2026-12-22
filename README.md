# ChatContinue

**让中断的 Codex 任务在原会话继续** · Windows 10 / 11 x64 · MIT · 8.9 RC5

最初做 ChatContinue，只是想睡个好觉。哪怕 Codex 半夜才恢复额度，我也不用爬起来发那句「继续」。

当 Codex 因额度不足或网络故障中断，ChatContinue 会根据你保存的规则核对条件，给**原会话**发一条消息，再跟踪它有没有开始新轮次。还能预测额度、预约消息，或把工作交给直属子代理。

[**在线体验续跑中心**](https://misaka16180.github.io/kedu-desktop/try.html)　·　[**从零设置一条规则**](https://misaka16180.github.io/kedu-desktop/try.html#setup)　·　[**下载 ChatContinue**](https://misaka16180.github.io/kedu-desktop/#download)　·　[**续跑图解**](https://misaka16180.github.io/kedu-desktop/guide.html#resume-1)　·　[**官网**](https://misaka16180.github.io/kedu-desktop/)

![ChatContinue 续跑中心，等待网络恢复的主会话、下次核验时间和后台状态](docs/resume.png)

## 先让一条会话自动继续

1. **选会话**　完整解压后双击 **ChatContinue.exe**。在 **续跑中心 → 设置自动续跑** 选「只保护一条已有主会话」，核对标题和会话 ID。
2. **选条件**　勾选额度恢复或网络中断，点「生成单会话草稿」。默认消息是「继续」，可自定义门槛、消息和随机等待。
3. **看范围**　点 **核对并保存 → 确认保存**。回到续跑中心，确认正在监听、范围正确。保持电脑唤醒，Codex 可用。默认关闭，单独使用续跑无需安装插件。
4. **查结果**　在任务记录看下次核验时间、是否入队、是否出现对应轮次。已入队时先查原回执。结束后仍需回原会话确认结果。

> **会话已经中断了？** 新规则不会批量重放历史消息。在 **自动续跑 → 已中断** 核对原会话，符合条件时可选「接管这一次中断」。条件已经满足时，确认后可能立即投递。
>
> 自动发送可能消耗额度并执行工具。正常结束、用户取消和仍在重连的会话不会触发自动续跑。每个中断只尝试一次，同会话 30 分钟内最多一次，本机 24 小时最多 12 次。

## 下载和安装

| 选择一个版本 | GitHub | 夸克网盘 | 解压后打开 |
| --- | --- | --- | --- |
| **Windows 免安装版**（推荐） | [直接下载](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Windows-x64.zip) | [01 免安装版](https://pan.quark.cn/s/438b7b6ae429) | 进入 ChatContinue，双击 ChatContinue.exe |
| **源码版** | [下载源码](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Source.zip) | [02 自己构建](https://pan.quark.cn/s/a70eed7bc798) | 进入 kedu-desktop，双击 Build-ChatContinue.bat |

如果你也用夸克，欢迎转存后下载。符合平台规则时，我可能获得一小笔推广收益。你的支持是我持续更新 ChatContinue 的最大动力。GitHub 也能直接下载，选你方便的就好。

从网盘下载时，请进入中文文件夹，选文件名带 **rc.5** 的 ZIP。若只看到旧版，请用 GitHub 获取本版。下载后可[在浏览器核对文件](https://misaka16180.github.io/kedu-desktop/#verify)，无需安装校验工具。

**两个版本均随附 ChatContinue Bridge 插件。** 让 Codex 加载消息桥或让子代理领取和回复消息时，点 **续跑中心 → 配置 Bridge 插件 → 自动准备插件**。随后到 Codex 插件页安装，或在 ChatContinue 里手动确认安装并启用。回到 ChatContinue 即可自检。已有可用接入无需重复安装。

[在线演练安装](https://misaka16180.github.io/kedu-desktop/try.html#settings)　·　[插件图解](https://misaka16180.github.io/kedu-desktop/guide.html#bridge-1)　·　[插件注册工具](codex-plugin/README.md)　·　[MCP 源码](Codex%20Bridge/engine/mcp.py)　·　[单独下载同版插件](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Bridge.zip)　·　[版本说明](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.5)

[**Windows 实操图解**](https://misaka16180.github.io/kedu-desktop/guide.html) · [下载与 Windows 提示](docs/windows.md) · [Windows 免安装](docs/portable.md) · [操作手册](Codex%20Bridge/使用说明.md) · [Bridge 接口](docs/bridge.md) · [隐私与安全](SECURITY.md)

**从旧版更新**　新程序放在单独的目录。保留旧程序和配置，先[查看更新步骤](docs/portable.md#upgrade)。

## 还可以做什么

| 场景 | 在 ChatContinue 里操作 |
| --- | --- |
| [给已有会话发消息](https://misaka16180.github.io/kedu-desktop/try.html#chat) | 按 Ctrl+K 查找会话，核对目标，查看历史、队列和回执。 |
| [定时留言](https://misaka16180.github.io/kedu-desktop/try.html#plan) | 给没有中断的会话指定时间、额度条件和消息。 |
| [给子代理发消息](https://misaka16180.github.io/kedu-desktop/try.html#agents) | 从已有主会话选择直属子代理。桌面信箱支持答复，外部接入可按规则转交。 |
| [预估还能用多久](https://misaka16180.github.io/kedu-desktop/try.html#usage) | 按账号实际提供的周期估算用量。续跑核验使用最新可用数据，预测只作参考。 |
| [查找用量高的会话](https://misaka16180.github.io/kedu-desktop/try.html#home) | 看实时速率、分时统计、缓存命中率、用量占比和成本估算。 |

<details>
<summary>查看单会话配置、会话与用量截图</summary>

![选中一条主会话并设置触发条件](docs/first-rule.png)

![已有会话与队列](docs/conversations.png)

![额度余量、分时统计和实时波形](docs/overview.png)

</details>

项目自有代码采用 [MIT](LICENSE) 许可。ChatContinue 是独立项目，与 OpenAI、CC Switch 或 ModelDial 无隶属关系。网页演示仅使用虚构数据，浏览器只记住配色和作者留言偏好，不连接 Codex 账号。

## 运行前须知

- **先试再装**　打开[采访短片示例](https://misaka16180.github.io/kedu-desktop/try.html#chat)，在会话里发「继续」，再点「查回执」。所有记录和回复都来自浏览器中的演示脚本。不会连接账号、调用模型或真的发出消息。
- **下载即用**　在 [GitHub Releases](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.5) 获取 Windows ZIP。当前未做发布者数字签名。仅遇到未知应用提醒时，核对一致且信任来源可选择「更多信息 → 仍要运行」。不想用预编译文件就[双击构建](docs/windows.md#build)。文件被隔离或删除？查看[保护历史与误报处理](docs/windows.md)。
- **自行编译**　完整解压 Source ZIP，双击根目录的 **Build-ChatContinue.bat**。首次联网获取并校验构建工具。完成后打开「构建结果」，里面有 ChatContinue.exe 所在的完整文件夹和免安装 ZIP。

### 启动

如果拿到 Windows x64 免安装包，请完整解压并双击 **ChatContinue.exe**。它自带 Python，无需运行下面的源码构建命令。详见[运行说明](docs/portable.md)。

### 直接读取订阅实测

在总览点 **连接 ModelDial → 连接并每天更新**。也可以选「只读取一次」。不需要密钥、代理插件或自己整理 JSON。到「模型与渠道」就能用同一批官方用量比较不同套餐。账号只有周额度时，按实际提供的窗口估算。

首次连接后，工作台在本机加密保存成功读到的折算基准。更新失败会保留上次结果并说明原因。可在「设置 → 订阅折算数据」改为手动更新、切换授权接口或断开来源。默认不连接在线折算源。

## 本地演示

想直接试用，请打开[网页工作台](https://misaka16180.github.io/kedu-desktop/try.html)。以下步骤供开发者从源码运行演示。

需要 Node.js 22 或更高版本、npm 及 Microsoft Edge。在解压后的项目根目录中运行下列命令。首次安装依赖需要联网。

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run build:web
npm run demo
```

Edge 会打开标有「模拟体验」的临时页面。无需登录、密钥或运行 Codex。页面读取随附的虚构数据，网络请求仅由测试代码在内存中响应，不启动监听端口。在「模型与渠道」用虚构的折算基准对比套餐。可以在「设置」中断开模拟来源，再从总览模拟连接。也可从总览点击会话或在自动续跑页调整门槛。发送、续跑和授权没有实际效果，部分系统操作和附件不可用。关闭演示窗口即结束。勿在演示里输入真实信息。

## 运行桌面版

桌面版会连接本机 Codex。只想看界面时使用上面的演示。

- 另需 Windows x64、64 位 Python 3.11+（含 `pythonw.exe`）、.NET Framework 4.x 的 C# 编译器、WebView2 运行时、已登录且可用的 Codex 客户端及 `codex.exe`。
- 先运行上面的 `npm ci`，再执行下列命令。首次构建从 NuGet 下载固定版本的 WebView2 SDK 并校验 SHA-256。不会注册插件、启用接口或设置开机启动。

```powershell
npm run build
& ".\Codex Bridge\Launch.cmd"
```

- 工作台沿用原来的配置目录，设置、排班和绑定保存在 `%CODEX_HOME%\kedu-desktop`，未设 `CODEX_HOME` 时使用 `%USERPROFILE%\.codex\kedu-desktop`。旧版独立 Bridge 的专有数据不会自动导入。工作台仍连接所选 Codex 环境，**能向该环境的真实会话投递消息**。请勿让两个版本同时守护同一会话。
- 默认为未绑定状态。普通用量查看无需启用 Bridge 接口或安装 CC Switch。只有需要外部程序或子代理收件时才配置 [本机接入](docs/bridge.md)。
- 自动续跑会按已保存规则追加消息，默认文案为「继续」，可能产生用量并触发工具操作。重要写入、购买或发布任务应由用户检查后再继续。
- **收起和退出**　点 **×** 会收进[系统托盘](https://misaka16180.github.io/kedu-desktop/guide.html#win-5)。左键单击 ChatContinue 图标恢复窗口，右键打开退出菜单。**退出后独立排班仍会运行**，要暂停投递，请先在 **续跑中心 → 暂停排班** 确认。

## 如何理解数字

- 每周余量由账号报告。只有周额度时，「近 5 小时」是统计时段。重置和套餐变化会分开计算。估算不控制自动续跑。
- 缓存命中率以输入为分母。API 估值、订阅成本分摊和实际账单是三个不同的数字。示例单价和月费仅供试算，价格和套餐可能变化。
- 估算成本时，同一模型和套餐先用手填值，其次是导入文件和在线基准。都缺少时可通过本机周额度变化校准原套餐。预测会优先采用本机实测。证据不足显示「—」。详见[折算方法和文件示例](docs/estimates.md)。演示中的基准仅供测试。
- 在线折算可选择 [ModelDial 公开订阅网页](https://modeldial.com/subscriptions)或兼容的授权 HTTPS 接口。网页解析可能随改版失效，订阅数据不随项目分发。使用前请核对[数据许可](https://modeldial.com/data-license)。ModelDial Radar 只作同配置测评样本对照，手动更新。来源、批次与改动见 [第三方声明](THIRD_PARTY_NOTICES.md)。

## 开发与验证

```powershell
npm test
npm run test:ui
npm run test:demo
npm run test:native
npm run check:release
```

前两项分别检查离线业务逻辑和基于虚构数据的界面流程。演示检查覆盖离线会话、排班、子代理和手机导航。原生检查需要先运行 `npm run build`，会在临时配置中短暂启动隐藏的 WebView2 窗口。最后一项校验源码清单和常见敏感信息。详见 [开发说明](CONTRIBUTING.md)。

## 在项目外生成本地发布包

在项目根目录运行。输出文件不能已存在。Windows 版会下载并核验固定的 CPython 嵌入包，构建双击启动器，附带对应源码，再以临时配置验证运行环境与隐藏窗口。两个命令都不会上传文件。

```powershell
npm run package:demo -- ..\ChatContinue-demo.html
npm run package:win -- ..\ChatContinue-windows-x64.zip
```

## 许可

[MIT License](LICENSE) 允许使用、修改、商业分发和闭源改编。分发软件或重要部分时请保留版权和许可声明。软件按现状提供。`private: true` 用于防止误发到 npm。第三方代码、图标及数据保留各自的条款，见 [第三方声明](THIRD_PARTY_NOTICES.md)。
