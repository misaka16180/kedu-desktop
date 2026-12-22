# 源码与验证

项目代码按 [MIT](LICENSE) 许可。请只提交自己有权按相同条款贡献的改动，并为第三方内容注明来源及许可证。

## 结构

| 路径 | 责任 |
| --- | --- |
| `codex-plugin/` | 自选的本机 Codex 插件、清单模板和注册工具。不包含用户配置。 |
| `src/` | React 桌面工作台、会话、仪表盘、排班、额度估算和交互 |
| `Codex Bridge/Bridge.pyw` | 桌面进程、单实例、界面请求分发 |
| `Codex Bridge/desktop/Shell.cs` | WinForms、系统托盘与 WebView2 |
| `Codex Bridge/engine/` | 本机会话接入、回执、子代理信箱、可选 MCP 入口和单目标网页 |
| `Codex Bridge/engine/planner/` | 额度读数、会话核验、排班、用量统计 |
| `site/` | 官网、文件核对、Windows 指南与在线体验外壳 |
| `tests/` | 隔离的业务测试和虚构示例 |
| `tools/` | 构建、演示、测试与源码检查 |

源码目录名为 `kedu-desktop`。界面统一使用「ChatContinue」。内部的 `Codex Bridge` 路径和 `bridge_*` 工具名沿用通信层约定。外部程序应按接口文档核验能力，不要依赖桌面按钮的文字或位置。

## 验证顺序

1. 在 Windows x64 的独立副本中运行 `npm ci --ignore-scripts --no-fund --no-audit`。用 `npm run build` 构建。脚本校验 WebView2 SDK 摘要后提取所需文件。若需离线重建，可将同一版本的原始 NuGet 包放入 `.build/`，包名与 SHA-256 见 [构建脚本](tools/build_desktop.py)。
2. `npm test` 分进程运行 `tests/test_*.py`、随机等待用例和额度、估值等 JavaScript 测试。进程间隔离能防止模拟客户端相互污染。
3. `npm run test:ui` 重新编译工作台，在 Edge 的临时上下文中使用本地虚构数据。可选择子集，如 `npm run test:ui -- publicUI periodUI87 bridgeUI`。额外截图写入 `.build/screens/`。
4. `npm run test:native` 只检查隐藏窗口的启动、窗口归属和退出。不会连接桌面后端。`npm run demo -- --capture` 会用虚构数据重建续跑中心、会话、规则和插件设置等说明图，更新后需目视检查。
5. `npm run check:release` 对照 `package.json` 检查操作手册和 Windows 指南的版本，再核对源码清单，拒绝清单外文件、符号链接、可疑路径、凭据形态和不符合要求的打包内容。扫描属于辅助检查，无法证明不存在所有隐私问题。任何打算纳入的新增文件都应先人工检查，再更新 `tools/source-files.txt`。
6. 在本地快照中运行 `python -I -B -X utf8 tools/check_source.py --zip ..\ChatContinue-candidate.zip` 生成候选包。目标必须位于项目树外，脚本不覆盖已有文件。解压至新目录，重新检查并构建。不要直接打包整个工作目录或复制安装目录。

## 免安装包

请在干净的源码副本中先完成上面的检查。运行 `npm run package:win -- ..\ChatContinue-windows-x64.zip`。构建器只读取审核过的源码、明确列出的新构建文件和校验过的第三方包，生成后解压到带中文和空格的目录自检。使用离线缓存时，可把 [Windows embeddable package (64-bit)](https://www.python.org/downloads/release/python-31411/) 放入 `.build\python-3.14.11-embed-amd64.zip`，摘要见 tools/portable.py。不要在产物中加入用户设置、授权或第三方订阅参考文件。

## Codex 桥接插件

插件与 ChatContinue 共用 MCP 引擎。源码中仅提交三个经过检查的 JSON 模板，机器上的绝对路径只在安装时填入。请勿提交安装后生成的插件源或插件缓存。

在源码树外创建一个空目录，将当前构建且已核对的 Windows ZIP 放入其中。以下示例使用相邻的 `release` 目录。插件 ZIP 包含清单、注册脚本、说明和 MIT 许可，归档时统一文本换行及顺序。

```powershell
python -I -B -X utf8 tools/bridge_addon.py ..\release
python -I -B -X utf8 tests/plugin_host.py ..\release\ChatContinue-8.9.0-rc.5-Windows-x64.zip ..\release\ChatContinue-8.9.0-rc.5-Bridge.zip --windows-sha256 <已核对的免安装包摘要>
```

集成验证要求 Windows x64 和支持插件的本机 Codex CLI。在空白临时配置中测试安装、重复安装、App Server 发现工具、卸载与冲突保护。测试不会登录、启动会话或调用模型。请传 `--windows-sha256` 指定该 ZIP 的摘要。将三个 ZIP 的摘要列入 SHA256SUMS.txt，网站和发行包使用同一份清单。

## 网站与文档的统一约定

| 页面 | 访客需要解决的问题 | 可直接完成的操作 |
| --- | --- | --- |
| 首页与在线体验 | 这个工具适合我吗？ | 先演示中断、核验、入队、启动，再引导选一条会话，最后是排班、插件和用量。 |
| 下载与文件核对 | 选哪个包，下载对了吗？ | 两种完整包都含插件，优先引导安装桌面版。网盘与 GitHub 核对版本及 ZIP 摘要。 |
| Windows 指南 | 下一步怎么做？ | 两条路线沿用相同的步骤条和核对界面。先展示动作，实拍、日志和排错按需展开。 |
| 操作手册与版本说明 | 退出后还有什么在运行？ | 分清收起窗口、退出工作台、暂停排班。用真实图标和菜单名称定位操作。 |

- **名称和图标**　软件名和字标统一用「ChatContinue」，「自动续跑」是功能名，插件叫「ChatContinue Bridge」。应用图标复用 `Codex Bridge/workbench/mark.svg`，与 Windows 图标共用源文件。用「系统托盘」说明位置，用「左键单击」「右键」说明动作。
- **样式和阅读**　沿用 `site/appearance.css` 的颜色变量和系统字体。按钮名、文件名、关键结果优先加粗。每一步先给操作，再给判断依据。区分真实截图、交互示意和模拟数据。
- **弹窗和偏好**　首次访问默认深色。首页、独立体验和指南共用配色，嵌入的体验不重复询问。作者留言只在下载相关的位置主动出现一次，可手动重开。保留两种渠道和推广收益披露，避免拦截或重定向原链接。
- **核对和隐私**　首页与指南复用 `site/verify.js`。比对的是本版文件内容。匹配不代表文件一定安全。文件只在本机读取，不提交到服务器，不写入站点偏好。

## 网页与离线演示

1. `npm run test:demo` 测试生成的静态演示。`site/simulator.js` 独立于回归测试数据和桌面宿主。请勿将本机会话、令牌、折算缓存或个人配置放入演示。
2. `node tools/site.cjs <发行附件目录> <新的站点目录>` 核对版本、下载链接、三份 ZIP 与 SHA256SUMS.txt，生成发布目录。线上体验从当前源码构建，无需访客下载 HTML。
3. `node tests/portal.cjs <新的站点目录> <发行附件目录>` 测试首次配色、作者留言、场景切换、核对、托盘示意和跳转。使用隔离浏览器检查手机与桌面宽度、深浅色、键盘和触屏。外部链接仅核对目标，不向网盘、GitHub 或 Codex 提交数据。
4. **发布前**　对照 `package.json` 检查 README、操作手册、Windows 说明、官网、发布说明和附件名。核实网盘中文目录、版本与摘要。保留既有版本的附件，仅将生成的站点目录交给 Pages 分支。
5. **发布后**　用无登录状态打开首页、指南和演示。检查首次配色、下载选择、返回路径和手机排版，再比对线上文件摘要。

## 验收边界

- 只使用模拟会话、临时配置和独立端口。不要用真实会话发送「测试」或「继续」。
- 实际供应商可用性、休眠会话能否被唤醒、真实模型判断和外部业务结果不属于离线测试结论。
- 展示用的额度估值不得替代排班的账号校验。投递结果未知时按原编号核查。用户取消或出现新轮次后，不要重放旧任务。
- 公开托管前复核权属、第三方许可和发布渠道。源码包不含 Git 历史或自动发布流程。免安装包未进行发布者代码签名。
