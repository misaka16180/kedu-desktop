# 源码与验证

项目代码按 [MIT](LICENSE) 许可。请只提交自己有权按相同条款贡献的改动，并为第三方内容注明来源及许可证。

## 结构

| 路径 | 责任 |
| --- | --- |
| `src/` | React 桌面工作台、会话、仪表盘、排班、额度估算和交互 |
| `Codex Bridge/Bridge.pyw` | 桌面进程、单实例、界面请求分发 |
| `Codex Bridge/desktop/Shell.cs` | WinForms、系统托盘与 WebView2 |
| `Codex Bridge/engine/` | 本机会话接入、回执、子代理信箱、可选 MCP 入口和单目标网页 |
| `Codex Bridge/engine/planner/` | 额度读数、会话核验、排班、用量统计 |
| `tests/` | 隔离的业务测试和虚构示例 |
| `tools/` | 构建、演示、测试与源码检查 |

源码目录名为 `kedu-desktop`。界面统一使用「刻度 KEDU」。内部的 `Codex Bridge` 路径和 `bridge_*` 工具名沿用通信层约定。外部程序应按接口文档核验能力，不要依赖桌面按钮的文字或位置。

## 验证顺序

1. 在 Windows x64 的独立副本中运行 `npm ci --ignore-scripts --no-fund --no-audit`。用 `npm run build` 构建。脚本校验 WebView2 SDK 摘要后提取所需文件。若需离线重建，可将同一版本的原始 NuGet 包放入 `.build/`，包名与 SHA-256 见 [构建脚本](tools/build_desktop.py)。
2. `npm test` 分进程运行 `tests/test_*.py`、随机等待用例和额度、估值等 JavaScript 测试。进程间隔离能防止模拟客户端相互污染。
3. `npm run test:ui` 重新编译工作台，在 Edge 的临时上下文中使用本地虚构数据。可选择子集，如 `npm run test:ui -- publicUI periodUI87 bridgeUI`。额外截图写入 `.build/screens/`。
4. `npm run test:native` 只检查隐藏窗口的启动、窗口归属和退出。不会连接桌面后端。`npm run demo -- --capture` 会用虚构数据重建三张说明图，更新后需目视检查。
5. `npm run check:release` 核对源码清单，拒绝清单外文件、符号链接、可疑路径、凭据形态和不符合要求的打包内容。扫描属于辅助检查，无法证明不存在所有隐私问题。任何打算纳入的新增文件都应先人工检查，再更新 `tools/source-files.txt`。
6. 在本地快照中运行 `python -I -B -X utf8 tools/check_source.py --zip ..\kedu-candidate.zip` 生成候选包。目标必须位于项目树外，脚本不覆盖已有文件。解压至新目录，重新检查并构建。不要直接打包整个工作目录或复制安装目录。

## 免安装包

请在干净的源码副本中先完成上面的检查。运行 `npm run package:win -- ..\Kedu-windows-x64.zip`。构建器只读取审核过的源码、明确列出的新构建文件和校验过的第三方包，生成后解压到带中文和空格的目录自检。使用离线缓存时，可把 [Windows embeddable package (64-bit)](https://www.python.org/downloads/release/python-31411/) 放入 `.build\python-3.14.11-embed-amd64.zip`，摘要见 tools/portable.py。不要在产物中加入用户设置、授权或第三方订阅参考文件。

## 网页与离线演示

运行 `npm run test:demo` 测试真实生成的静态文件。`site/simulator.js` 独立于回归测试假数据和桌面宿主。禁止复制本机会话、访问令牌、折算缓存和用户数据到演示。`node tools/site.cjs <发行附件目录> <新的站点目录>` 会核对三份附件与 SHA256SUMS.txt，生成官网、分步指南和嵌入式演示，不执行上传。浏览器演示保留已校验的应用与示例数据，只在网页外层加入配色和导航。发布后不改旧版附件。版本更新时同步修改附件名、发布链接、网盘目录和校验文件。

发布前用 `node tests/portal.cjs <新的站点目录>` 检查页面、主题、场景切换和链接。外部链接只检查目标地址，测试不向网盘、GitHub 或 Codex 提交数据。更新网盘时，核对不同版本的目录、文件名和摘要，在所有推广链接旁保留收益披露。将生成目录作为独立的 Pages 发布分支，不要公开整个构建工作目录。

## 验收边界

- 只使用模拟会话、临时配置和独立端口。不要用真实会话发送「测试」或「继续」。
- 实际供应商可用性、休眠会话能否被唤醒、真实模型判断和外部业务结果不属于离线测试结论。
- 展示用的额度估值不得替代排班的账号校验。投递结果未知时按原编号核查。用户取消或出现新轮次后，不要重放旧任务。
- 公开托管前复核权属、第三方许可和发布渠道。源码包不含 Git 历史或自动发布流程。免安装包未进行发布者代码签名。
