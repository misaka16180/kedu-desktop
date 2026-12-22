# ChatContinue · Windows 免安装版

适用于 Windows 10 / 11 x64。解压整个文件夹，保留各子目录，双击 **ChatContinue.exe**。无需另装 Python、Node 或开发工具。

- 需要 Microsoft Edge WebView2 运行时。系统中缺少时，可从[微软官方下载页](https://developer.microsoft.com/microsoft-edge/webview2/)安装 Evergreen Runtime。
- 需要已登录的 Codex 与本机 Codex CLI。先打开 Codex 并登录，或确保系统能够找到 `codex.exe`。
- 本包未做发布者代码签名。仅有陌生应用提醒时，[核对文件](https://misaka16180.github.io/kedu-desktop/#verify)且信任来源后可选「更多信息 → 仍要运行」。也可[自己构建](windows.md#build)。若出现具体威胁或 EXE 消失，先查保护历史，按[分情况说明](windows.md)处理。

[逐步下载、核对与构建说明](windows.md) · [在线演示](https://misaka16180.github.io/kedu-desktop/) · [核对本版文件](https://misaka16180.github.io/kedu-desktop/#verify)

## 第一次设置自动续跑

1. **选目标**　点「续跑中心 → 设置自动续跑」。首次可只保护一条已有主会话，核对标题和 ID。
2. **选条件**　选择额度恢复或网络中断，生成草稿。消息默认为「继续」。核对范围、门槛和消息后，点「核对并保存 → 确认保存」。
3. **看监听状态**　在续跑中心确认正在监听。先前已中断的会话可在「自动续跑 → 已中断」核对并单独接管。
4. **看回执**　电脑需保持唤醒、Codex 需可用。到「任务记录」区分等待、入队和启动。已入队时先查原回执，避免重复发送。自动投递可能消耗额度或执行工具。

[逐步配置](https://misaka16180.github.io/kedu-desktop/guide.html#resume-1) · [空白演示](https://misaka16180.github.io/kedu-desktop/try.html#setup)

## 会话和插件

- 只用主会话续跑、排班和额度预测，无需安装插件。在「会话」给已有主会话发消息前，请核对目标和内容。
- **让子代理收件或随 Codex 加载消息桥**　点「续跑中心 → 配置 Bridge 插件 → 自动准备插件」，核对目录并确认。到 Codex 的「插件」中手动安装，或点 ChatContinue 中的 **手动安装并启用**。完成后回到 ChatContinue 自检。已有可用插件请保留原接入。[配置图解](https://misaka16180.github.io/kedu-desktop/guide.html#bridge-1) · [本机接入](bridge.md)
- **用量和预测**　在「额度预测」查看剩余时间，在「用量总览」查看会话、分时统计与缓存命中率。需要套餐对比时可[连接 ModelDial](estimates.md)。

## 系统托盘和排班

- **收起**　点右上角 **×**。工作台图标位于屏幕右下角时钟旁的系统托盘。没看到时，点 **∧** 展开隐藏图标。
- **恢复**　左键单击 ChatContinue 图标，或再次打开快捷方式。[查看互动示意](https://misaka16180.github.io/kedu-desktop/guide.html#win-5)
- **退出**　保存草稿，右键单击 ChatContinue 图标，选 **退出工作台…** 并确认。也可以选 **设置 → 窗口与托盘 → 退出工作台**。

**退出工作台后，独立排班仍会运行。** 如需暂停投递，请先在 **续跑中心 → 暂停排班** 确认。该操作对本机所有账号生效，已入队的消息不受影响。

删除或移动目录前，先暂停排班、核对任务、停用入口，确认相关进程均已退出。

<a id="upgrade"></a>
## 从之前的版本更新

- **先保留旧目录。** 保存草稿，在系统托盘退出旧工作台。不要覆盖正在运行的后台程序。新版完整解压到单独的目录。
- **核对原有任务。** 在同一个 Codex 环境中，工作台沿用 `%CODEX_HOME%` 下的 `kedu-desktop`，默认位置为 `%USERPROFILE%\.codex\kedu-desktop`。已有的排班、开关和授权仍可能生效。不要重复建任务。早期独立 Bridge 的其他目录不会自动导入。
- **只在用插件时处理。** 如果要切换已登记的插件，请先用旧版 `codex-plugin\Bridge.cmd` 选 **3 → Y**。在新版 **续跑中心 → 配置 Bridge 插件** 中重新准备、手动安装并启用，再运行自检。旧会话可能仍加载旧进程，请保留旧程序，直到对应进程全部退出。

## 隔离自检

运行 `ChatContinue.exe --self-check` 时，程序仅使用临时目录验证内置 Python、模块导入和隐藏的 WebView2 窗口，随后退出。退出码为 0 表示通过。不会连接真实账号、启动排班后台或发送消息。

[操作手册](../Codex%20Bridge/使用说明.md) · [安全说明](../SECURITY.md) · [MIT](../LICENSE) · [第三方声明](../THIRD_PARTY_NOTICES.md)

免安装包内的 `Source.zip` 对应本版源码。内置 CPython 的许可和第三方声明位于 `runtime\LICENSE.txt`。Windows 免安装包不包含 Codex、CC Switch 或 WebView2 运行时。
