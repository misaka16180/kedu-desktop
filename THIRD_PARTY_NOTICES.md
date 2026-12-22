# 第三方声明

以下许可分别适用于对应的作品和数据。它们不为 ChatContinue 自身的代码授予许可。

## 软件和图标

| 组件 | 使用方式 | 随附文本 |
| --- | --- | --- |
| React 与 React DOM 19.2.8 | 工作台界面，构建时打包 | [React](licenses/react.txt) · [React DOM](licenses/react-dom.txt) |
| Scheduler | React 运行时依赖 | [Scheduler](licenses/scheduler.txt) |
| Lucide React 0.562.0 | 工作台图标 | [Lucide React](licenses/lucide-react.txt) |
| Lucide 图标路径 | Bridge 网页中筛选并转换为 JavaScript 数组 | [图标声明](Codex%20Bridge/engine/Lucide-LICENSE.txt) |
| Microsoft WebView2 SDK 1.0.4078.44 | Windows 桌面宿主，构建时从 NuGet 获取 | [许可文本](licenses/WebView2-LICENSE.txt) · [第三方声明](licenses/WebView2-NOTICE.txt) |

构建器和界面测试分别使用 esbuild 与 Playwright。具体版本、来源和完整性值见 [package-lock.json](package-lock.json)。源码包不附带 Node、Python、Edge、Codex、CC Switch、依赖目录、编译产物或 WebView2 运行时。另行分发二进制文件时请重新核对相应依赖条款，保留配套声明。构建会生成 `workbench/LICENSES.txt` 和宿主目录内的 `LICENSE.txt`、`NOTICE.txt`。

## Windows 免安装版

Windows 包附带 [CPython 3.14.11 嵌入式包](https://www.python.org/downloads/release/python-31411/)，按原样解压，不修改解释器及随附文件。Python 和随附库的版权、许可与第三方声明保存在包内的 `runtime\LICENSE.txt`。其中的 Microsoft 可再发行组件仅供 Windows 使用，其他平台请自行选择对应运行时。Python 解释器未包含在源码包里。参见 [Python 许可及历史](https://docs.python.org/3.14/license.html)。

## 测评数据

[ModelDial Radar](https://modeldial.com/leaderboard/coding) 的公开雷达测评数据依照 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。适用范围见 [ModelDial 数据许可](https://modeldial.com/data-license)。

- 初始快照发布于 2026-12-22 03:31:15 UTC。批次为 `evaluation-19fa3c45dedcf162144cc7ffc567ded3e42ad05a17cb0fb257c409e8b44b4158`。
- [项目内样本](Codex%20Bridge/engine/planner/radar.json) 从 [公开索引](https://modeldial.com/api/v1/radar/latest.json) 和 [参考快照](https://modeldial.com/data/reference-snapshots/latest.json) 中筛选适用配置，提取并重命名用量、模型、思考强度和参考费用等字段。保留批次和发布时间。手动更新后，以设备缓存的批次为准。
- 该样本用于测评对照。本项目没有打包 ModelDial 的订阅折算表、实时监测服务数据、题目、徽标或产品页面。演示中的额度和月度基准是人为构造的圆整数，不应作为真实定价依据。
- 桌面版支持用户主动连接 [ModelDial 订阅比较](https://modeldial.com/subscriptions)，在用户设备上读取公开页面中的折算数值。订阅表没有套用 Radar 的 CC BY 声明。MIT 仅覆盖项目自有代码。请根据[数据许可](https://modeldial.com/data-license)核实自动读取、商业使用及再分发权限。授权接口的格式和权限由各提供方确定。
- 工作台的订阅分摊和预测由本项目计算。ModelDial 未为本产品或预测背书。

## 其他参考

API 估值采用 [公开费率页面](https://developers.openai.com/api/docs/pricing/) 所对应的本地参考值，来源日期和计算方式可在 [pricelist.js](src/pricelist.js) 与 [valuation.js](src/valuation.js) 查看。报价、模型和套餐会变化，不提供实时价格保证。

Codex、ChatGPT、OpenAI、CC Switch、Microsoft Edge、WebView2、ModelDial 等名称用于说明兼容性和数据来源。相关商标归各自权利人所有。项目图标与「ChatContinue」名称用于标识本项目，公开发布前应另行核对命名。
