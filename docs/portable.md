# 刻度 KEDU · Windows 免安装版

适用于 Windows 10 / 11 x64。解压整个文件夹，保留各子目录，双击 **KEDU.exe**。无需另装 Python、Node 或开发工具。

- 需要 Microsoft Edge WebView2 运行时。系统中缺少时，可从[微软官方下载页](https://developer.microsoft.com/microsoft-edge/webview2/)安装 Evergreen Runtime。
- 需要已登录的 Codex 与本机 Codex CLI。先打开 Codex 并登录，或确保系统能够找到 `codex.exe`。
- 本包未做发布者代码签名。仅有陌生应用提醒时，[核对文件](https://misaka16180.github.io/kedu-desktop/#verify)且信任来源后可选「更多信息 → 仍要运行」。也可[自己构建](windows.md#build)。若出现具体威胁或 EXE 消失，先查保护历史，按[分情况说明](windows.md)处理。

[逐步下载、核对与构建说明](windows.md) · [在线演示](https://misaka16180.github.io/kedu-desktop/) · [核对本版文件](https://misaka16180.github.io/kedu-desktop/#verify)

## 第一次打开

1. 在「用量总览」查看本机记录。首次统计会建立本机索引，部分历史可能无法核实。
2. 在「模型与渠道」核对账号套餐和实付月费。足够的同套餐读数可以校准成本。要跨套餐试算，在总览点「连接 ModelDial → 连接并每天更新」。也可只读取一次，或填写、导入自己的[折算基准](estimates.md)。切换到手动更新或断开来源请到「设置 → 订阅折算数据」。
3. 需要发送消息时，在「会话」里确认已有会话和待发内容。只有想让外部工具收发消息时，才需要设置[本机接入](bridge.md)。免安装版的 MCP 解释器为包内的 `runtime\python.exe`。
4. 需要自动续跑时，确认会话范围、门槛、次数和提示词再启用。提交消息可能消耗额度、触发工具或外部操作。

## 可选的 Codex 桥接插件

需要子代理收件和回复时，双击 **codex-plugin → Bridge.cmd**。目录里没有这个文件夹时，可以[单独下载插件 ZIP](https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-Codex-Bridge.zip)。解压后运行 **Bridge.cmd**，选择平时用的 **KEDU.exe**。只看用量无需安装。[安装和卸载说明](https://github.com/misaka16180/kedu-desktop/tree/main/codex-plugin)

## 系统托盘和排班

- **收起**　点右上角 **×**。工作台图标位于屏幕右下角时钟旁的系统托盘。没看到时，点 **∧** 展开隐藏图标。
- **恢复**　左键单击刻度图标，或再次打开快捷方式。[查看互动示意](https://misaka16180.github.io/kedu-desktop/guide.html#win-5)
- **退出**　保存草稿，右键单击刻度图标，选 **退出工作台…** 并确认。也可以选 **设置 → 窗口与托盘 → 退出工作台**。

**退出工作台后，独立排班仍会运行。** 如需暂停投递，请先在 **用量总览 → 暂停排班** 确认。该操作对本机所有账号生效，已入队的消息不受影响。

删除或移动目录前，先暂停排班、核对任务、停用入口，确认相关进程均已退出。

## 已有旧版

旧的个人安装与此版本使用不同的配置位置。新工作台默认读取所选 Codex 环境，配置保存在 `%CODEX_HOME%\kedu-desktop`。没有设置环境变量时使用 `%USERPROFILE%\.codex\kedu-desktop`。不自动导入绑定、消息、密钥、排班或旧版私有数据。请勿让两个工作台同时对同一个会话自动续跑。先观察，决定切换后再启用规则。

## 隔离自检

运行 `KEDU.exe --self-check` 时，程序仅使用临时目录验证内置 Python、模块导入和隐藏的 WebView2 窗口，随后退出。退出码为 0 表示通过。不会连接真实账号、启动排班后台或发送消息。

[操作手册](../Codex%20Bridge/使用说明.md) · [安全说明](../SECURITY.md) · [MIT](../LICENSE) · [第三方声明](../THIRD_PARTY_NOTICES.md)

免安装包内的 `Source.zip` 对应本版源码。内置 CPython 的许可和第三方声明位于 `runtime\LICENSE.txt`。Windows 免安装包不包含 Codex、CC Switch 或 WebView2 运行时。
