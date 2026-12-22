# Windows 下载、校验和一键构建

[在线试用](https://misaka16180.github.io/kedu-desktop/try.html) · [本版发布页](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.3) · [在浏览器核对文件](https://misaka16180.github.io/kedu-desktop/#verify) · [项目主页](https://github.com/misaka16180/kedu-desktop)

刻度是独立开源项目，当前为 **8.9 RC3 预发布版**。适用于 Windows 10 / 11 x64。工作台能向真实会话发送消息并可能消耗额度。想先看看操作流程，可以直接用网页里的示例账号体验。网页回复来自预设脚本，刷新即可重置。请不要输入真实的密钥或私人信息。

**大多数人**选 Windows 免安装包。如果希望自己生成程序，直接跳到[一键构建](#build)。[跟着图解走一遍](https://misaka16180.github.io/kedu-desktop/guide.html) · [切到源码构建路线](https://misaka16180.github.io/kedu-desktop/guide.html#build-1)。

## 1　选对下载文件

只想体验功能？[打开网页工作台](https://misaka16180.github.io/kedu-desktop/try.html)即可，不需要下载。

| 选择一个版本 | GitHub | 夸克网盘 | 解压后打开 |
| --- | --- | --- | --- |
| **Windows 免安装版**（推荐） | [直接下载](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Windows-x64.zip) | [01 免安装版](https://pan.quark.cn/s/438b7b6ae429) | 进入 KEDU，双击 KEDU.exe |
| **源码版** | [下载源码](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Source.zip) | [02 自己构建](https://pan.quark.cn/s/a70eed7bc798) | 进入 kedu-desktop，双击 Build-KEDU.bat |

如果刻度帮到了你，欢迎从夸克网盘下载。符合平台规则时，我可能获得推广收益，用于后续开发。GitHub 也能直接下载，选你方便的就好。

从网盘下载时，请进入中文文件夹，选择里面的 ZIP。下载后可[在浏览器核对文件](https://misaka16180.github.io/kedu-desktop/#verify)，无需安装校验工具。

如果你从 GitHub 发布页手动选择，请展开 **Assets**。免安装版以 **Windows-x64.zip** 结尾，一键构建版以 **Source.zip** 结尾。请勿误选 GitHub 自动生成的 Source code。需要手动核对时，可取用 [SHA256SUMS.txt](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/SHA256SUMS.txt)。

下图是本版 GitHub 发布页的附件列表。普通使用选以 Windows-x64.zip 结尾的那一行。

![GitHub 发布页实拍，Windows 免安装包在第三行](release-assets.png)

## 2　核对文件，只需要浏览器

从[本项目的核对区](https://misaka16180.github.io/kedu-desktop/#verify)选择文件。**核对原始 Windows ZIP 最方便**，整个压缩包里的文件都在核对范围内。网盘下载也适用。结果只在你的浏览器中计算，网页收不到你的文件。

1. 点「选择文件核对」，选本版 Windows ZIP 或源码 ZIP。解压后也可以单独选 `KEDU.exe`、`BridgeDesk.exe` 和 `Build-KEDU.bat`。
2. **校验一致**时，检查页面显示的实际文件名，再照下方提示操作。它只说明所选文件和本次发布内容一致，单独核对一个 EXE 不会检查同目录的其他文件。
3. **校验不一致**时，核对版本。重新打包、自己编译、GitHub 自动生成的 Source code 和旧版的摘要通常不同。使用本版原始文件再次尝试，仍不一致就不要运行。

![实测下载的 Windows ZIP 与发布页一致，校验区显示了下一步](release-check.png)

<details>
<summary>不用网页，在本机用 PowerShell 核对 ZIP</summary>

从本版 GitHub 发布页打开 SHA256SUMS.txt。在下载目录打开 PowerShell，执行 [Get-FileHash](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/get-filehash)，对照相同文件名那一行的 64 位摘要，大小写不限。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\Kedu-8.9.0-rc.3-Windows-x64.zip'
```

</details>

## 3　看到 Windows 提示，选你遇到的那一项

本版启动器和工作台暂未做发布者代码签名。**如果只是陌生应用提醒，核对一致且信任来源，可以继续。不想直接运行下载的 EXE，就选[本机一键构建](#build)。** 如果有具体威胁名称，按照第 ③ 项处理。文件校验一致也不能单独证明安全。

### ① 下载时提示「不常下载」

检查地址栏，项目应为 `github.com/misaka16180/kedu-desktop`。浏览器只提示下载次数较少、没有具体威胁时，认可来源后可在下载列表里选择「保留」，下载完成再核对 ZIP。若有明确的恶意文件提示，按第 ③ 项处理。

### ② 双击后提示「Windows 已保护你的电脑」或「未知发布者」

检查文件名和来源。仅有 [SmartScreen 信誉提醒](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)时，已核对一致并信任此版本，可以点 **更多信息 → 仍要运行**。不同 Windows 版本按钮名称有差异。没有此按钮时看第 ④ 项。若要求管理员权限，先取消并排查原因，免安装包正常启动不需要提权。

### ③ 解压后 EXE 消失、被隔离或杀毒软件报毒

1. 先检查压缩包名称。Windows 包里有 `KEDU\KEDU.exe`。源码包里只有构建脚本，没有现成的启动器。若系统隐藏了扩展名，找名为 KEDU、类型为「应用程序」的文件。
2. 打开 **Windows 安全中心 → 病毒和威胁防护 → 保护历史记录**。使用其他安全软件时，在它的隔离区或查杀记录中找对应时间、路径和检测名称。区分被处理的是 ZIP、启动器，还是里面的运行库。
3. **暂时不能确认是否误报**时，保留隔离，向安全软件厂商申请复核。Defender 用户可使用[微软样本复核入口](https://www.microsoft.com/en-us/wdsi/filesubmission)。只提交公开发布的程序样本，勿上传个人配置、密钥、会话或数据目录。等待时可以用[在线演示](https://misaka16180.github.io/kedu-desktop/try.html)。
4. **厂商复核或管理员已确认是误报**后，优先更新病毒库重试。仍需放行时，只处理核实过的这一个文件。Defender 在「保护历史记录」展开对应项目，按状态使用「操作 → 在设备上允许」或「还原」。其他杀毒软件的同类选项可能叫「信任此文件」或「加入白名单」。如果已删除，允许后需重新解压已核对的包，原始 ZIP 也被删时再从本页下载核对。不要把整个下载目录或磁盘加入排除项。
5. 只是不希望信任预编译包？可审阅源码后在本机构建。如果源码、依赖或本机构建的文件也有明确威胁提示，保留隔离并继续核实。

[微软文档 · 保护历史记录中的操作和区别](https://support.microsoft.com/zh-cn/windows/security/windows-security/protection-history-in-the-windows-security-app)

### ④ 智能应用控制或单位策略阻止，没有继续选项

[智能应用控制不提供单个应用的例外](https://support.microsoft.com/zh-cn/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions)。受管理的电脑请交由管理员审核。可以直接使用网页体验，无需关闭防护。自建文件没有自动获得可信签名，也可能受设备策略限制。

## 4　双击打开，试着收起和退出

1. 在资源管理器右键 Windows ZIP，选「全部解压」。选择自己有写入权限的本机目录。请先退出 ZIP 预览，再进入解压出的 **KEDU** 文件夹。
2. 双击 **KEDU.exe**，保留整个目录。不要单独拖走 EXE。需要桌面入口时，右键它，在「显示更多选项」里选「发送到 → 桌面快捷方式」。
3. 第一次打开，检查总览中的套餐和用量，再看「会话」。需要本机已登录的 Codex 和可用的 Codex CLI。缺少 WebView2 时可从[微软获取 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。套餐只有周额度时只显示周额度。订阅成本为估算。
4. 点右上角 **×**，工作台收到 Windows 托盘。点任务栏右下角的上箭头展开隐藏图标，左键点绿色 K 图标回到原窗口。再次打开桌面快捷方式也能唤回窗口。
5. 要退出窗口和托盘，右键绿色 K → **退出工作台…** → **退出工作台**。如果选「取消」，窗口和托盘都会保留。**独立排班仍会工作**。希望暂停投递，先在用量总览点「暂停排班」，核对状态后再退出。

![工作台内的退出确认框，取消会保留窗口，确认退出不停止独立后台](quit-confirm.png)

<details>
<summary>检查解压后的文件结构</summary>

```text
KEDU
├─ KEDU.exe           双击此文件
├─ Codex Bridge       工作台与后台模块
├─ runtime            随附的 Python 运行库
├─ support            自检程序
├─ README.md          快速入门
└─ Source.zip         对应的完整源码
```

</details>

配置和个人数据保存在所选 Codex 目录里的 `kedu-desktop`。请勿把它上传到仓库、网盘或问题报告。在线订阅参考需主动选择「连接 ModelDial」，可单次读取或允许每天更新。「自动续跑」和「外部接入」按需要启用。发送给真实会话的内容可能消耗额度。

<a id="build"></a>
## 5　自己构建 EXE，不用输入代码

1. 从表格下载 **带版本号的 Source.zip**，完成核对。右键「全部解压」，建议选较短的本机路径。进入 `kedu-desktop`，找到与 README.md 同层的 **Build-KEDU.bat**，保留整份源码。
2. 审阅并信任源码后双击脚本，不需要预先安装 Python 或 Node.js。首次联网获取固定版本的依赖并校验，来源包括 python.org、nodejs.org、registry.npmjs.org 和 api.nuget.org。电脑需要 Edge、WebView2 和系统的 .NET Framework 4.x 编译器。
3. 保持构建窗口打开，等到 **[6/6] 构建完成**。程序会打开「构建结果」下本次的独立文件夹。进入 KEDU，双击 **KEDU.exe**。同层 ZIP 可留作备份。重复构建不会覆盖上次结果。

| 卡在哪一步 | 接下来检查什么 |
| --- | --- |
| 1 / 6 | 是否完整解压，是否能连到 python.org。脚本不会修改系统 Python。 |
| 2 / 6 或 3 / 6 | 检查源码完整性、网络和可用空间。依赖校验失败时重新下载原包，保留校验。 |
| 4 / 6 | 检查 Edge、.NET Framework 编译器和 NuGet 访问。 |
| 5 / 6 | 检查 WebView2 和保护历史记录。自检使用临时配置，不发送消息。 |
| 6 / 6 但文件夹未弹出 | 打开源码目录中的「构建结果」，进入最近生成的子目录。 |

## RC3 发行包实测

从公开的 GitHub 发布页下载 Windows ZIP 和源码 ZIP。Windows 自带解压程序取出 110 个文件，与发行包逐一核对一致。启动器保留网络来源标记，隔离自检用时约 2.6 秒，随后从另一份完整解压的目录成功打开了工作台。此设备没有遇到拦截提示，安全提示部分按微软文档编写，没有模拟系统弹窗。

完整源码放在带中文和空格的目录中，运行同一份 BAT 的无暂停测试模式，首次下载依赖、编译、打包和自检约 54 秒。脚本完成第 6 步并生成 KEDU.exe。这些耗时仅供参考。界面截图使用示例数据，退出确认框来自隔离测试。

## 6　更新或移除

先核对待执行消息、暂停排班、退出工作台，并确认引用该目录的插件或后台已经停用。免安装版没有单独卸载程序。将旧程序目录移到备份位置，解压新版本到独立目录。核对原任务和规则后按需恢复排班。请勿删除整个 Codex 目录。旧版 Bridge 的专有配置不会自动迁移，不要让两个版本同时管理同一批会话。

遇到问题，请记下版本、文件名、操作步骤和提示原文。截图时遮住个人路径、账号、会话标题及密钥。普通安装问题可到 [Issues](https://github.com/misaka16180/kedu-desktop/issues) 反馈，安全问题请先读[安全说明](../SECURITY.md)。

[查看本版实操截图](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.3) · [在线试用](https://misaka16180.github.io/kedu-desktop/try.html#chat)
