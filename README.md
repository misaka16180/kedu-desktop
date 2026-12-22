# 刻度 KEDU

**Codex 会话与用量工作台** · Windows x64 · 8.9.0-rc.3

看清还剩多少额度，找到需要接手的会话，让符合规则的中断任务在原会话里继续。

[**刻度官网**](https://misaka16180.github.io/kedu-desktop/)　·　[**在线体验工作台**](https://misaka16180.github.io/kedu-desktop/try.html)　·　[**下载与安装**](https://misaka16180.github.io/kedu-desktop/#download)　·　[**版本说明**](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.3)

打开网页即可试用，无需注册、下载文件或连接 Codex。首次访问默认使用深色，可以切换到浅色，或在右上角选择跟随系统。官网、演示和指南共用配色偏好。浏览器只记住你选的配色和是否还需要显示「作者有话说」。

| 选择一个版本 | GitHub | 夸克网盘 | 解压后打开 |
| --- | --- | --- | --- |
| **Windows 免安装版**（推荐） | [直接下载](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Windows-x64.zip) | [01 免安装版](https://pan.quark.cn/s/438b7b6ae429) | 进入 KEDU，双击 KEDU.exe |
| **源码版** | [下载源码](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Source.zip) | [02 自己构建](https://pan.quark.cn/s/a70eed7bc798) | 进入 kedu-desktop，双击 Build-KEDU.bat |

如果你也用夸克，欢迎转存后下载。符合平台规则时，我可能获得一小笔推广收益。你的支持是我持续更新刻度的最大动力。GitHub 也能直接下载，选你方便的就好。

从网盘下载时，请进入中文文件夹，选择里面的 ZIP。下载后可[在浏览器核对文件](https://misaka16180.github.io/kedu-desktop/#verify)，无需安装校验工具。

**[Codex 桥接插件](codex-plugin/README.md) · 可选**　想让 Codex 加载消息桥、供子代理收件和回复？[单独下载插件 ZIP](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Codex-Bridge.zip)，解压后双击 **Bridge.cmd**。已有 8.9 RC3 无需重装，只看用量也无需安装插件。[查看 MCP 源码](Codex%20Bridge/engine/mcp.py)

[**Windows 实操图解**](https://misaka16180.github.io/kedu-desktop/guide.html) · [下载与 Windows 提示](docs/windows.md) · [Windows 免安装](docs/portable.md) · [连接 ModelDial](docs/estimates.md#连接-modeldial) · [开发者本地演示](#本地演示) · [桌面构建](#运行桌面版) · [操作手册](Codex%20Bridge/使用说明.md) · [Bridge 接口](docs/bridge.md) · [隐私与安全](SECURITY.md)

> 项目自有代码采用 [MIT](LICENSE) 许可。图片和演示使用虚构记录。刻度是独立项目，与 OpenAI、CC Switch 或 ModelDial 无隶属关系。

![刻度工作台用量总览，显示示例套餐、可用时长、分时统计和实时波形](docs/overview.png)

## 从一个会话开始

1. **找到原会话**　按 Ctrl+K 搜索标题或会话 ID，核对目标后查看对话、事件和队列。需要协作时，在原会话选取直属子代理。
2. **判断何时继续**　总览按账号实际提供的周期展示余量。柱形图用于比较时段，波形用于观察最近变化。点击图表查看对应会话和用量。
3. **安排下一条消息**　选定接收会话、时间、额度条件和消息内容。自动续跑可按会话覆盖全局规则，支持额度恢复、网络中断和随机等待。
4. **确认结果**　在任务记录里检查消息是否入队、是否出现对应轮次。已入队不保证会话已启动，轮次结束也不能证明文件已交付或外部操作成功。

<details>
<summary>查看会话和自动续跑界面</summary>

![同一工作台中的已有会话与队列](docs/conversations.png)

![全局规则与会话级续跑设置](docs/rules.png)

</details>

## 第一次使用

- **先试再装**　打开[采访短片示例](https://misaka16180.github.io/kedu-desktop/try.html#chat)，在会话里发「继续」，再点「查回执」。所有记录和回复都来自浏览器中的演示脚本。不会连接账号、调用模型或真的发出消息。
- **下载即用**　在 [GitHub Releases](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.3) 获取 Windows ZIP。当前未做发布者数字签名。仅遇到未知应用提醒时，核对一致且信任来源可选择「更多信息 → 仍要运行」。不想用预编译文件就[双击构建](docs/windows.md#build)。文件被隔离或删除？查看[保护历史与误报处理](docs/windows.md)。
- **自行编译**　完整解压 Source ZIP，双击根目录的 **Build-KEDU.bat**。首次联网获取并校验构建工具。完成后打开「构建结果」，里面有 KEDU.exe 所在的完整文件夹和免安装 ZIP。

### 启动

如果拿到 Windows x64 免安装包，请完整解压并双击 **KEDU.exe**。它自带 Python，无需运行下面的源码构建命令。详见[运行说明](docs/portable.md)。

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

Edge 会打开标有「本地演示 · 虚构数据」的临时页面。无需登录、密钥或运行 Codex。页面读取随附的虚构数据，网络请求仅由测试代码在内存中响应，不启动监听端口。在「模型与渠道」用虚构的折算基准对比套餐。可以在「设置」中断开模拟来源，再从总览模拟连接。也可从总览点击会话或在自动续跑页调整门槛。发送、续跑和授权没有实际效果，部分系统操作和附件不可用。关闭演示窗口即结束。勿在演示里输入真实信息。

## 运行桌面版

桌面版会连接本机 Codex。只想看界面时使用上面的演示。

- 另需 Windows x64、64 位 Python 3.11+（含 `pythonw.exe`）、.NET Framework 4.x 的 C# 编译器、WebView2 运行时、已登录且可用的 Codex 客户端及 `codex.exe`。
- 先运行上面的 `npm ci`，再执行下列命令。首次构建从 NuGet 下载固定版本的 WebView2 SDK 并校验 SHA-256。不会注册插件、启用接口或设置开机启动。

```powershell
npm run build
& ".\Codex Bridge\Launch.cmd"
```

- 本版把新设置、排班和绑定放在 `%CODEX_HOME%\kedu-desktop`，未设 `CODEX_HOME` 时使用 `%USERPROFILE%\.codex\kedu-desktop`。不迁移旧版 Bridge 数据。工作台仍连接所选 Codex 环境，**能向该环境的真实会话投递消息**。请勿让两个版本同时守护同一会话。
- 默认为未绑定状态。普通用量查看无需启用 Bridge 接口或安装 CC Switch。只有需要外部程序或子代理收件时才配置 [本机接入](docs/bridge.md)。
- 自动续跑会按已保存规则追加消息，默认文案为「继续」，可能产生用量并触发工具操作。重要写入、购买或发布任务应由用户检查后再继续。
- **收起和退出**　点 **×** 会收进[系统托盘](https://misaka16180.github.io/kedu-desktop/guide.html#win-5)。左键单击刻度图标恢复窗口，右键打开退出菜单。**退出后独立排班仍会运行**，要暂停投递，请先在 **用量总览 → 暂停排班** 确认。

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
npm run package:demo -- ..\Kedu-demo.html
npm run package:win -- ..\Kedu-windows-x64.zip
```

## 许可

[MIT License](LICENSE) 允许使用、修改、商业分发和闭源改编。分发软件或重要部分时请保留版权和许可声明。软件按现状提供。`private: true` 用于防止误发到 npm。第三方代码、图标及数据保留各自的条款，见 [第三方声明](THIRD_PARTY_NOTICES.md)。
