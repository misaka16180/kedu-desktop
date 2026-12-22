# Windows 下载、校验和一键构建

[在线试用](https://misaka16180.github.io/kedu-desktop/try.html) · [本版发布页](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.5) · [在浏览器核对文件](https://misaka16180.github.io/kedu-desktop/#verify) · [项目主页](https://github.com/misaka16180/kedu-desktop)

**ChatContinue 8.9 RC5** 是独立开源的 Windows 10 / 11 x64 预发布版。桌面版可以向真实会话发消息，可能消耗额度。

- **想先试用**　[打开网页工作台](https://misaka16180.github.io/kedu-desktop/try.html)直接操作。会话和回复都是示例，刷新后重置。请勿输入密钥或隐私信息。
- **想直接用**　[跟着免安装图解走一遍](https://misaka16180.github.io/kedu-desktop/guide.html#win-1)。
- **想自己构建 EXE**　查看[构建图解](https://misaka16180.github.io/kedu-desktop/guide.html#build-1)或下方的[一键构建说明](#build)。
- **想找回窗口或退出**　[试试系统托盘操作](https://misaka16180.github.io/kedu-desktop/guide.html#win-5)。

## 1　选对下载文件

| 选择一个版本 | GitHub | 夸克网盘 | 解压后打开 |
| --- | --- | --- | --- |
| **Windows 免安装版**（推荐） | [直接下载](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Windows-x64.zip) | [01 免安装版](https://pan.quark.cn/s/438b7b6ae429) | 进入 ChatContinue，双击 ChatContinue.exe |
| **源码版** | [下载源码](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Source.zip) | [02 自己构建](https://pan.quark.cn/s/a70eed7bc798) | 进入 kedu-desktop，双击 Build-ChatContinue.bat |

如果你也用夸克，欢迎转存后下载。符合平台规则时，我可能获得一小笔推广收益。你的支持是我持续更新 ChatContinue 的最大动力。GitHub 也能直接下载，选你方便的就好。

- **夸克网盘**　打开对应的中文文件夹，选文件名带 **rc.5** 的 ZIP。如果网盘尚未更新，请从 GitHub 下载。
- **GitHub 发布页**　展开 **Assets**。免安装版认准 **Windows-x64.zip**，一键构建版认准 **Source.zip**。跳过 GitHub 自动生成的 Source code。
- **手动校验**　可另取 [SHA256SUMS.txt](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/SHA256SUMS.txt)。

![官网的两种下载选择，左侧为免安装版，右侧为源码版](release-assets.png)

<a id="verify"></a>
## 2　核对文件，只需要浏览器

在[官网核对区](https://misaka16180.github.io/kedu-desktop/#verify)、[免安装指南](https://misaka16180.github.io/kedu-desktop/guide.html#win-2)或[构建指南](https://misaka16180.github.io/kedu-desktop/guide.html#build-2)都能直接核对。文件只在浏览器里读取，不上传。

1. 点 **选择文件核对**，选刚下载的 **原始 ZIP**。网盘下载的副本也适用。
2. **校验一致**　看一眼匹配的文件名，再进入解压或构建步骤。要查看完整摘要，可展开 **查看完整 SHA-256**。
3. **校验不一致**　先不要运行。核实版本和来源，重新下载同一版本。旧版、重新打包的文件和自行构建的程序，摘要通常不同。

> **两份完整包都包含插件。** 只用主会话自动续跑时，下载免安装版即可。单独的插件 ZIP 需要已有同版 ChatContinue，不能独立运行。

也能单独核对 `ChatContinue.exe`、`BridgeDesk.exe` 和 `Build-ChatContinue.bat`。单独核对只能确认所选文件的内容，不能检查旁边的其他组件。

![官网的文件核对区，选中原始 ZIP 后由浏览器在本机计算摘要](release-check.png)

<details>
<summary>不用网页，在本机用 PowerShell 核对 ZIP</summary>

从本版 GitHub 发布页打开 SHA256SUMS.txt。在下载目录打开 PowerShell，执行 [Get-FileHash](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/get-filehash)，对照相同文件名那一行的 64 位摘要，大小写不限。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\ChatContinue-8.9.0-rc.5-Windows-x64.zip'
```

</details>

## 3　看到 Windows 提示，选你遇到的那一项

本版启动器和工作台暂未做发布者代码签名。**仅有陌生应用提醒**时，核对一致且信任来源后可继续。也可以选择[本机一键构建](#build)。

看到**具体威胁名称**，请先按第 ③ 项处理。文件校验一致本身不能证明安全。

### ① 下载时提示「不常下载」

检查地址栏，项目应为 `github.com/misaka16180/kedu-desktop`。浏览器只提示下载次数较少、没有具体威胁时，认可来源后可在下载列表里选择「保留」，下载完成再核对 ZIP。若有明确的恶意文件提示，按第 ③ 项处理。

### ② 双击后提示「Windows 已保护你的电脑」或「未知发布者」

检查文件名和来源。仅有 [SmartScreen 信誉提醒](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)时，已核对一致并信任此版本，可以点 **更多信息 → 仍要运行**。不同 Windows 版本按钮名称有差异。没有此按钮时看第 ④ 项。若要求管理员权限，先取消并排查原因，免安装包正常启动不需要提权。

### ③ 解压后 EXE 消失、被隔离或杀毒软件报毒

1. 先检查压缩包名称。Windows 包里有 `ChatContinue\ChatContinue.exe`。源码包里只有构建脚本，没有现成的启动器。若系统隐藏了扩展名，找名为 ChatContinue、类型为「应用程序」的文件。
2. 打开 **Windows 安全中心 → 病毒和威胁防护 → 保护历史记录**。使用其他安全软件时，在它的隔离区或查杀记录中找对应时间、路径和检测名称。区分被处理的是 ZIP、启动器，还是里面的运行库。
3. **暂时不能确认是否误报**时，保留隔离，向安全软件厂商申请复核。Defender 用户可使用[微软样本复核入口](https://www.microsoft.com/en-us/wdsi/filesubmission)。只提交公开发布的程序样本，勿上传个人配置、密钥、会话或数据目录。等待时可以用[在线演示](https://misaka16180.github.io/kedu-desktop/try.html)。
4. **厂商复核或管理员已确认是误报**后，优先更新病毒库重试。仍需放行时，只处理核实过的这一个文件。Defender 在「保护历史记录」展开对应项目，按状态使用「操作 → 在设备上允许」或「还原」。其他杀毒软件的同类选项可能叫「信任此文件」或「加入白名单」。如果已删除，允许后需重新解压已核对的包，原始 ZIP 也被删时再从本页下载核对。不要把整个下载目录或磁盘加入排除项。
5. 只是不希望信任预编译包？可审阅源码后在本机构建。如果源码、依赖或本机构建的文件也有明确威胁提示，保留隔离并继续核实。

[微软文档 · 保护历史记录中的操作和区别](https://support.microsoft.com/zh-cn/windows/security/windows-security/protection-history-in-the-windows-security-app)

### ④ 智能应用控制或单位策略阻止，没有继续选项

[智能应用控制不提供单个应用的例外](https://support.microsoft.com/zh-cn/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions)。受管理的电脑请交由管理员审核。可以直接使用网页体验，无需关闭防护。自建文件没有自动获得可信签名，也可能受设备策略限制。

## 4　打开 ChatContinue，认识系统托盘

1. **解压**　右键 Windows ZIP，选 **全部解压**，指定能写入的本机目录。关闭 ZIP 预览，进入解压后的 **ChatContinue** 文件夹。
2. **打开**　双击 **ChatContinue.exe**。请保留整个目录，运行时需要旁边的组件。
3. **设置续跑**　打开 **续跑中心 → 设置自动续跑**，先选一条已有主会话。选择触发条件，生成草稿，点 **核对并保存 → 确认保存**。回到续跑中心查看范围和监听状态。
4. **已有中断**　规则只处理新的中断。若需要接管，进入 **自动续跑 → 已中断**，选中原会话后核对「接管这一次中断」。
5. **查结果**　保持电脑唤醒和 Codex 可用。在任务记录点「查原回执」。入队、启动和轮次结束是不同的状态。最终结果请回原会话确认。

[自动续跑图解](https://misaka16180.github.io/kedu-desktop/guide.html#resume-1) · [单会话设置演示](https://misaka16180.github.io/kedu-desktop/try.html#setup)

![只保护一条已有主会话](first-rule.png)

需要已登录的 Codex 和本机可用的 Codex CLI。系统缺少 WebView2 时，可从[微软官网](https://developer.microsoft.com/microsoft-edge/webview2/)安装 Evergreen Runtime。

**添加桌面入口**　右键 ChatContinue.exe，选 **发送到 → 桌面快捷方式**。看不到「发送到」时，先点「显示更多选项」。

### 窗口收起后，去哪里找？

点右上角的 **×** 只会收起窗口。在屏幕右下角时钟旁的**系统托盘**找 ChatContinue 图标。没看到时，点 **∧** 展开隐藏图标。[微软的系统托盘说明](https://support.microsoft.com/zh-cn/windows/experience/personalization/customize-the-taskbar-in-windows)

[![系统托盘操作示意，左键单击 ChatContinue 图标恢复窗口，右键显示菜单](system-tray.png)](https://misaka16180.github.io/kedu-desktop/guide.html#win-5)

[在网页里练习托盘操作](https://misaka16180.github.io/kedu-desktop/guide.html#win-5) · 练习不会操作电脑上的程序。

| 你想做什么 | 操作 |
| --- | --- |
| **恢复窗口** | 左键单击 ChatContinue 图标，或再次打开桌面快捷方式。 |
| **退出工作台** | 保存草稿，右键单击 ChatContinue 图标，选 **退出工作台…** 并确认。选「取消」会保留窗口和托盘图标。 |
| **找不到图标时退出** | 重新打开 ChatContinue.exe，选 **设置 → 窗口与托盘 → 退出工作台**。 |
| **暂停投递** | 在 **续跑中心 → 暂停排班** 确认暂停。这个操作对本机所有账号生效，已入队的消息不受影响。 |

**退出工作台后，已启用的独立排班仍会运行。** 想暂停后续投递，请在退出前暂停排班。

![工作台内的退出确认框，取消会保留窗口，确认退出不停止独立后台](quit-confirm.png)

<details>
<summary>检查解压后的文件结构</summary>

```text
ChatContinue
├─ ChatContinue.exe           双击此文件
├─ Codex Bridge       工作台与后台模块
├─ codex-plugin       插件注册与自检工具
├─ runtime            随附的 Python 运行库
├─ support            自检程序
├─ README.md          快速入门
└─ Source.zip         对应的完整源码
```

</details>

**个人数据**　配置保存在所选 Codex 目录里的 `kedu-desktop`。请勿把它上传到仓库、网盘或问题报告。

**可选功能**　订阅参考需主动选择「连接 ModelDial」，可单次读取或允许每天更新。「自动续跑」和「外部接入」按需要启用。

<a id="build"></a>
## 5　自己构建 EXE，不用输入代码

1. **下载并核对**　选择带版本号的 **Source.zip**，右键「全部解压」。建议选较短的本机路径，保留整份源码。
2. **双击脚本**　进入 `kedu-desktop`，找到与 README.md 同层的 **Build-ChatContinue.bat**。审阅并信任源码后双击脚本，保持窗口打开。
3. **等待完成**　看到 **[6/6] 构建完成** 后，在自动打开的结果目录里进入 **ChatContinue**，双击 **ChatContinue.exe**。同层 ZIP 可留作备份。

**首次需要联网**。脚本会下载并核验固定版本的依赖，无需预装 Python 或 Node.js。来源包括 python.org、nodejs.org、registry.npmjs.org 和 api.nuget.org。请保留 Edge、WebView2 和系统的 .NET Framework 4.x 编译器。

**第 2 步下载很慢？** 先看已下载的 MB 是否还在增加。若下载中断，脚本会重试一次。两次都失败时，可用浏览器从 [Node.js 官方下载同版 ZIP](https://nodejs.org/dist/v24.19.0/node-v24.19.0-win-x64.zip)，在 Build-ChatContinue.bat 旁新建 `.build` 文件夹，放入原始 ZIP 后再双击脚本。无需解压 Node.js，也不用改系统设置。脚本会先核对文件大小和 SHA-256。

每次构建使用单独的目录。没有自动弹出窗口时，从 **构建结果 → 本次生成的目录 → ChatContinue** 找到程序。

| 卡在哪一步 | 接下来检查什么 |
| --- | --- |
| 1 / 6 | 是否完整解压，是否能连到 python.org。脚本不会修改系统 Python。 |
| 2 / 6 或 3 / 6 | 检查源码完整性、网络和可用空间。依赖校验失败时重新下载原包，保留校验。 |
| 4 / 6 | 检查 Edge、.NET Framework 编译器和 NuGet 访问。 |
| 5 / 6 | 检查 WebView2 和保护历史记录。自检使用临时配置，不发送消息。 |
| 6 / 6 但文件夹未弹出 | 打开源码目录中的「构建结果」，进入最近生成的子目录。 |

**如何检查是否能启动**　正常打开后，先在「续跑中心」核对后台状态。需要单独检查运行环境时，在 ChatContinue.exe 所在目录打开 PowerShell，运行下面两行。返回 `0` 表示启动器、运行环境和测试窗口通过检查。自检使用临时配置，不发消息。

```powershell
$check = Start-Process -FilePath '.\ChatContinue.exe' -ArgumentList '--self-check' -PassThru -Wait
$check.ExitCode
```

## 可选　安装 ChatContinue Bridge

**[下载插件 ZIP](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-Bridge.zip)**　·　[查看源码和安装说明](../codex-plugin/README.md)

1. **准备**　主会话自动续跑无需安装插件。需要子代理收件或由 Codex 加载消息桥时，在「续跑中心 → 配置 Bridge 插件」选择「自动准备插件」，核对目录。旧版只用[对应版本的发行附件](https://github.com/misaka16180/kedu-desktop/releases)。
2. **手动启用**　打开 Codex → 插件，在「ChatContinue · 本机」选择「ChatContinue Bridge」并安装。也可点 ChatContinue 的 **手动安装并启用**，确认后完成。无需两边都装。插件加载时可能恢复此前启用的接入和排班。
3. **自检**　回到 ChatContinue，点「重新检测」或「运行自检」。工具尚未在当前会话加载时，先保存工作再重开 Codex。需要脚本安装，可双击 **codex-plugin → Bridge.cmd**，选 **1** 只准备，或选 **4** 再按 **Y** 安装并启用，选 **2** 自检。[分步图解](bridge.md)
4. **移动前卸载**　在本版 Bridge.cmd 输入 **3** 并确认。卸载插件会保留授权和排班，停止投递需在工作台中另行操作。

## 6　更新或移除

1. **先核对**　如果不想让任务在升级期间投递，请先暂停排班并检查队列。保存草稿，从系统托盘退出工作台。退出窗口后独立排班仍可运行。
2. **保留旧目录**　把新版单独解压，避免覆盖后台正在使用的文件。原来装过插件且需要切换时，请先用旧版 `codex-plugin\Bridge.cmd` 选 **3 → Y**，再按上节在新版准备、启用、自检。
3. **打开新版**　同一个 Codex 环境仍沿用 `kedu-desktop` 配置目录。核对已有规则、接入和任务后，按需恢复此前暂停的排班。无需重新创建同一条任务。
4. **移除旧程序**　只在确认相关后台、插件进程都不再使用旧目录后再移除。请保留个人配置目录，勿删除整个 Codex 目录。

遇到问题，请记下版本、文件名、操作步骤和提示原文。截图时遮住个人路径、账号、会话标题及密钥。普通安装问题可到 [Issues](https://github.com/misaka16180/kedu-desktop/issues) 反馈，安全问题请先读[安全说明](../SECURITY.md)。

[查看本版发行说明](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.5) · [在线试用](https://misaka16180.github.io/kedu-desktop/try.html#setup)
