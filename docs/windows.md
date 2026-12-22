# Windows 下载、校验和一键构建

[在线试用](https://misaka16180.github.io/kedu-desktop/try.html) · [本版发布页](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.2) · [在浏览器核对文件](https://misaka16180.github.io/kedu-desktop/#verify) · [项目主页](https://github.com/misaka16180/kedu-desktop)

刻度是独立开源项目，当前为 **8.9 RC2 预发布版**。适用于 Windows 10 / 11 x64。工作台能向真实会话发送消息并可能消耗额度。想先看看操作流程，可以直接用网页里的示例账号体验。网页回复来自预设脚本，刷新即可重置。请不要输入真实的密钥或私人信息。

## 1　选对下载文件

在发布页向下找到 **Assets**。如果只看到标题，展开它。GitHub 自动生成的 Source code 归档与本项目单独上传的源码包是不同的压缩文件。

| 你想做什么 | 选择哪个附件 | 打开方式 |
| --- | --- | --- |
| 在自己的电脑上使用 | [Kedu-8.9.0-rc.2-Windows-x64.zip](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.2/Kedu-8.9.0-rc.2-Windows-x64.zip) | 全部解压，进入 KEDU，双击 KEDU.exe |
| 在本机从源码生成 EXE | [Kedu-8.9.0-rc.2-Source.zip](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.2/Kedu-8.9.0-rc.2-Source.zip) | 全部解压，进入 kedu-desktop，双击 Build-KEDU.bat |
| 在浏览器中离线体验 | [Kedu-8.9-Interactive.html](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.2/Kedu-8.9-Interactive.html) | 用新版 Edge 或 Chrome 打开，无需登录 |
| 核对下载是否完整 | [SHA256SUMS.txt](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.2/SHA256SUMS.txt) | 每行对应一个发布附件 |

## 2　下载前后遇到提示

**发布者暂未为启动器和桌面宿主做代码签名。** 是否出现提示取决于系统策略、下载方式、信誉和检测结果。不要关闭安全服务、添加排除项或把陌生文件加入信任列表。源码脚本同样属于可执行内容，使用前也要核对来源。

| 看到了什么 | 建议动作 |
| --- | --- |
| 浏览器提示文件不常下载、未知或存在风险 | 先暂停。核对地址栏的 `github.com/misaka16180/kedu-desktop`、版本及完整文件名。无法判断时使用在线演示，保留提示原文联系维护者。 |
| 下载完成，但打开时提示「Windows 已保护你的电脑」或「未知发布者」 | 取消运行，先按下方流程核对。摘要一致只说明文件与发布附件相同，不能证明一定安全。对来源有疑问就不要运行。 |
| 智能应用控制、组织策略明确阻止运行 | 不要修改设备策略。受管电脑请交给管理员审核。可以先使用网页版。 |
| Defender 或其他安全服务显示具体威胁、已隔离、文件被删除 | 停止运行。到「Windows 安全中心 → 病毒和威胁防护 → 保护历史记录」查看检测名称和时间。不要自行还原隔离文件。 |
| 文件无法解压、校验不符或 GitHub 自动生成的归档校验失败 | 检查是否下载了表格中带版本号的附件。校验不符就停止，重新从原发布页下载。不要混用不同版本的文件。 |

参考微软关于 [SmartScreen 下载信誉](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)和[智能应用控制](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/overview)的说明。遇到提示时请截取提示框和检测名称，遮住个人路径、账号、会话标题及密钥。普通安装问题可以到 [Issues](https://github.com/misaka16180/kedu-desktop/issues) 反馈，安全问题请先看[安全说明](../SECURITY.md)。

### 不用命令核对文件

1. 从 GitHub 项目主页进入[网页核对区](https://misaka16180.github.io/kedu-desktop/#verify)。通过其他渠道下载时也使用同一入口。
2. 点「选择文件核对」，选择原始 ZIP 或 HTML。页面使用浏览器在本机计算摘要，不上传所选文件。
3. 看到「校验一致」后再确认匹配的文件名和版本。若出现不匹配，先别运行。不要选解压后的 EXE、重新压缩的 ZIP 或其他版本。

如果需要独立核对，在保存文件的目录打开 PowerShell，使用[微软提供的 Get-FileHash](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/get-filehash) 命令。输出的 64 位十六进制值应与原发布页清单中对应文件一行完全一致，大小写不限。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\Kedu-8.9.0-rc.2-Windows-x64.zip'
```

## 3　启动桌面版

右键 Windows ZIP，选「全部解压」。选一个自己有写入权限的本机文件夹，保留完整目录。不要从压缩包预览窗口直接运行。双击 **KEDU.exe**。可右键该文件，使用「显示更多选项 → 发送到 → 桌面快捷方式」。

```text
KEDU
├─ KEDU.exe           双击此文件
├─ Codex Bridge       工作台和后台程序
├─ runtime            随附的 Python
├─ support            启动检查
├─ README.md          快速入门
└─ Source.zip         对应的完整源码
```

- 确认本机已安装并登录 Codex，能找到 Codex CLI。缺少 WebView2 时请从[微软官方页面](https://developer.microsoft.com/microsoft-edge/webview2/)获取 Evergreen Runtime。
- 第一次打开先检查总览、会话和额度。套餐只返回周额度时只显示周额度。订阅成本是估算，实际以账单为准。
- 要用在线折算，打开「连接 ModelDial」，选择只读取一次或允许每天更新。直到你确认才访问在线来源。演示页已放入虚构参考数据。
- 「自动续跑」和「外部接入」按需启用。不要让多个版本同时管理同一组会话。最小化到托盘、退出工作台和暂停排班是三个不同操作。独立后台可以在退出窗口后继续运行。
- 安装目录和个人数据分开保存。个人设置、授权和排班位于所选 Codex 目录下的 `kedu-desktop`。不要把它上传到仓库、网盘或问题报告。

## 4　双击构建 EXE

1. 解压 **Source.zip**，找到与 README.md 同层的 **Build-KEDU.bat**。建议解压到较短的本机路径。该脚本必须和完整源码一起使用。
2. 双击脚本。无需先安装开发环境，无需输入命令。脚本不需要管理员权限。首次联网从 python.org、nodejs.org、registry.npmjs.org 和 api.nuget.org 获取固定版本的构建依赖，并校验文件。电脑还需保留 Edge、WebView2 和 .NET Framework 4.x 编译器。
3. 保持窗口打开，等待 6 个步骤完成。最后一步会打开「构建结果」下本次的独立文件夹。进入 KEDU，双击 **KEDU.exe**。同层的 ZIP 可留作备份。重复构建不会覆盖上次结果。
4. 失败时看最后一个步骤编号。第 1 至 3 步检查网络、磁盘空间和下载文件校验。第 4 步检查 Edge 和 .NET 编译器，第 5 步检查 WebView2、系统日志和安全提示。不要改动校验值。自行编译不会产生受信任的发布者签名，仍须遵循设备安全策略。

## 5　更新或移除

先核对待执行消息、暂停排班、退出工作台，并确认引用该目录的插件或后台已经停用。免安装版没有单独卸载程序。将旧程序目录移到备份位置，解压新版本到独立目录，检查启动和设置后再决定是否保留备份。请勿删除整个 Codex 目录。旧版 Bridge 的专有配置不会自动迁移。

[查看带截图的最新发布说明](https://github.com/misaka16180/kedu-desktop/releases/tag/v8.9.0-rc.2) · [试用会话和回执](https://misaka16180.github.io/kedu-desktop/try.html#chat)
