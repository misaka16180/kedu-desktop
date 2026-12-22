"use strict";
const page = (id) => document.getElementById(id);
const project = "https://github.com/misaka16180/kedu-desktop";
const website = new URL("./", location.href).href;
const release = project + "/releases/tag/v8.9.0-rc.3";
const base = project + "/releases/download/v8.9.0-rc.3/";
const help = project + "/blob/main/docs/windows.md";
const link = (url, text, cls = "") =>
  '<a target="_blank" rel="noopener" class="' + cls + '" href="' + url + '">' + text + "</a>";
const shot = (file, alt, caption, cls = "") =>
  '<figure><button type="button" class="zoom" aria-label="放大' +
  alt +
  '"><img class="' +
  cls +
  '" src="' +
  file +
  '" alt="' +
  alt +
  '"></button><figcaption>' +
  caption +
  " · 点击图片放大</figcaption></figure>";
const faq = (q, answer) => "<details><summary>" + q + "</summary>" + answer + "</details>";
const warning = faq(
  "只提示未知发布者，能继续吗？",
  "<p>本版未做发布者数字签名。若浏览器只提醒不常下载，核对项目来源后可选「保留」。核对文件一致、你也信任来源，且仅为 SmartScreen 的信誉提醒，可以点「更多信息 → 仍要运行」。不放心可选「自己构建」。</p>" +
    "<p>有具体威胁名称或单位策略拦截时，请查看" +
    link(help, "分情况操作指南") +
    "。不要关闭保护。</p>",
);
const missing = faq(
  "KEDU.exe 消失了，或被报告为病毒",
  "<p>先确认下载的是 Windows 版。打开「Windows 安全中心 → 保护历史记录」，或查看杀毒软件隔离区中的文件和检测名称。不能确认安全时保留隔离，向安全软件厂商申请复核。</p>" +
    "<p>确认误报后，只对此项选择「在设备上允许」或单文件信任。文件已删除时，再次解压核对过的 ZIP。" +
    link(help, "查看还原和误报说明") +
    "</p>",
);
function steps(build) {
  const file = "Kedu-8.9.0-rc.3-" + (build ? "Source" : "Windows-x64") + ".zip";
  const mirror = build
    ? "https://pan.quark.cn/s/a70eed7bc798"
    : "https://pan.quark.cn/s/438b7b6ae429";
  const folder = build ? "02 源码版（自己构建）" : "01 Windows 免安装版（推荐）";
  return [
    [
      "选文件",
      build ? "下载带脚本的源码包" : "下载 Windows 免安装包",
      "<p>只要下载 <strong>" +
        file +
        "</strong>。" +
        (build
          ? "请用带一键构建脚本的版本，避免选到 GitHub 自动生成的 Source code。"
          : "程序和运行库都在这个 ZIP 里。") +
        "</p>" +
        '<div class="sources">' +
        link(base + file, "GitHub 直接下载 ↓", "download") +
        '<a class="download mirror" aria-describedby="funding" href="' +
        mirror +
        '" rel="sponsored noopener noreferrer" target="_blank">夸克网盘 ↗</a></div>' +
        '<p class="funding" id="funding">使用夸克时，打开「' +
        folder +
        "」，下载里面的 ZIP。符合平台规则时，我可能获得推广收益，用于维护刻度。任选一个渠道即可。</p>" +
        "<p>也可以在" +
        link(release, "GitHub 发布页") +
        "的 <strong>Assets</strong> 里找到文件。认准 <strong>" +
        (build ? "Source.zip" : "Windows-x64.zip") +
        "</strong> 结尾。</p>" +
        shot("release-assets.png", "GitHub 发布附件列表", "GitHub 发布页实拍") +
        warning,
    ],
    [
      "核对",
      "文件和发布页一致吗？",
      "<p>在" +
        link(website + "#verify", "文件核对区") +
        "点「选择文件核对」，选刚下载的 <strong>" +
        file +
        "</strong>。同样适用于网盘副本。核对只在浏览器内完成。</p>" +
        shot(
          "release-check.png",
          "Windows 包校验结果",
          "Windows 包实测截图 · 源码包会显示 Source.zip",
        ) +
        "<p>看到<strong>校验一致</strong>，再确认文件名。摘要相同只能证明内容相同。版本不对或摘要不符时，返回上一步重新下载。</p>" +
        faq(
          "不想在网页里选文件？",
          "<p>也可在本机核对 SHA-256。打开" +
            link(base + "SHA256SUMS.txt", "校验清单") +
            '，在下载目录的 PowerShell 中运行下面这条命令，逐位对照同名文件。</p><pre class="logs">Get-FileHash -Algorithm SHA256 -LiteralPath \'.\\' +
            file +
            "'</pre>",
        ),
    ],
    build
      ? [
          "构建",
          "双击 Build-KEDU.bat",
          "<p>右键源码 ZIP，选<strong>全部解压</strong>。进入 kedu-desktop 文件夹，确认并信任源码后双击 <code>Build-KEDU.bat</code>。请保留同目录的其他文件。首次需联网，无需手动安装开发工具。</p>" +
            '<figure><pre class="logs">[1/6] Preparing a verified, private Python runtime...\n[2/6] 检查源码，准备 Node.js 24。首次构建需要联网。\n[3/6] 按锁定版本安装前端依赖。\n[4/6] 编译桌面工作台，生成图标。请保留系统自带的 Edge。\n[5/6] 打包并在空配置下自检。\n<em>[6/6] 构建完成。请打开 KEDU 文件夹，双击 KEDU.exe。</em></pre><figcaption>RC3 源码包实测日志节选 · 此次约 54 秒，耗时取决于网络和电脑</figcaption></figure>' +
            "<p>在打开的结果目录进入 <strong>KEDU</strong>。如果没有弹出，请看源码目录里的「构建结果」，进入最新生成的子目录。自行编译的程序摘要可能不同。</p>" +
            faq(
              "构建没有完成",
              "<p>根据最后停住的步骤编号，查看" +
                link(help + "#build", "构建问题对照表") +
                "。保留网络校验和安全防护。</p>",
            ),
        ]
      : [
          "解压",
          "先解压整个文件夹",
          "<p>右键 Windows ZIP，选择<strong>全部解压</strong>，选一个自己可以写入的目录。进入里面的 <strong>KEDU</strong> 文件夹，保留运行库和工作台组件。</p>" +
            '<figure><div class="list">' +
            '<div class="item"><i class="folder"></i><b>Codex Bridge</b>工作台和后台</div>' +
            '<div class="item"><i class="folder"></i><b>runtime</b>运行库</div>' +
            '<div class="item"><i class="folder"></i><b>support</b>自检程序</div>' +
            '<div class="item selected"><img src="mark.svg" alt=""><b>KEDU.exe</b>双击这个文件</div>' +
            '<div class="item"><b>README.md</b>快速入门</div></div><figcaption>发行包真实文件清单节选 · 目录示意，非 Windows 截屏</figcaption></figure>' +
            "<p>隐藏扩展名时，启动文件显示为 <strong>KEDU</strong>，类型为「应用程序」。不要在压缩包预览窗口里直接运行。</p>" +
            missing,
        ],
    [
      "打开",
      "双击 KEDU.exe",
      "<p>确认电脑上已安装并登录 Codex。打开工作台，先看用量总览，再到「会话」里找一个已有会话。需要桌面入口，可以右键 KEDU.exe，选「显示更多选项 → 发送到 → 桌面快捷方式」。</p>" +
        shot("overview.png", "刻度用量总览", "示例数据 · 启动后以账号实际返回的额度为准", "tall") +
        "<p>本次下载包自检约 2.6 秒，未遇到拦截。其他设备的提示可能不同。" +
        link(website + "try.html", "在网页里先试一试 ↗") +
        "</p>" +
        warning +
        missing +
        faq(
          "打不开工作台",
          "<p>检查是否保留了完整文件夹。系统缺少 WebView2 时，从" +
            link("https://developer.microsoft.com/microsoft-edge/webview2/", "微软官网") +
            "安装 Evergreen Runtime。真实记录需要可用的本机 Codex CLI。</p>",
        ),
    ],
    [
      "退出",
      "收起窗口，或退出工作台",
      "<p>点窗口右上角的 <strong>×</strong> 会收进系统托盘。点击任务栏右下角的上箭头，找到绿色 K。左键单击可以恢复窗口，再次打开快捷方式也能回到原窗口。</p>" +
        "<p>要退出窗口和托盘，右键绿色 K，选择<strong>退出工作台…</strong>。确认前先保存草稿。下面是确认框。</p>" +
        shot("quit-confirm.png", "退出工作台确认框", "工作台退出确认框 · 隔离测试界面") +
        "<p><strong>独立排班仍会运行。</strong>如果希望暂停投递，请先在用量总览中选择「暂停排班」，核对状态后再退出。</p>" +
        faq(
          "旧版退出时提示无法打开刻度",
          "<p>RC3 修复了用量查询晚于窗口关闭导致的退出误报。检查桌面快捷方式是否仍指向旧目录。若新版启动时出现错误，请按原提示排查。</p>",
        ),
    ],
  ];
}
const dlg = document.querySelector("dialog");
function show() {
  const parsed = /^#(win|build)-([1-5])$/.exec(location.hash);
  const kind = parsed ? parsed[1] : "win",
    pos = parsed ? Number(parsed[2]) - 1 : 0;
  const stages = steps(kind === "build");
  const address = (i) => "#" + kind + "-" + (i + 1);
  for (const k of ["win", "build"]) page(k).setAttribute("aria-current", String(kind === k));
  page("steps").innerHTML = stages
    .map(
      (s, i) =>
        '<a href="' +
        address(i) +
        '" ' +
        (pos === i ? 'aria-current="step"' : "") +
        '><span class="num">0' +
        (i + 1) +
        "</span>" +
        s[0] +
        "</a>",
    )
    .join("");
  page("counter").textContent =
    (kind === "build" ? "本机构建" : "Windows 免安装包") +
    "　/　" +
    (pos + 1) +
    " / " +
    stages.length;
  page("title").textContent = stages[pos][1];
  page("content").innerHTML = stages[pos][2];
  page("prev").hidden = pos === 0;
  page("prev").href = address(Math.max(pos - 1, 0));
  page("next").href = pos < 4 ? address(pos + 1) : "try.html";
  page("next").textContent = pos < 4 ? "下一步 · " + stages[pos + 1][0] + " →" : "体验工作台 ↗";
  if (dlg.open) dlg.close();
  document.title = stages[pos][1] + " · 刻度 Windows 指南";
  if (parsed) page("title").focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
page("content").addEventListener("click", (e) => {
  const image = e.target.closest("button.zoom")?.querySelector("img");
  if (!image) return;
  page("large").src = image.src;
  page("large").alt = image.alt;
  dlg.showModal();
});
dlg.addEventListener("click", (e) => {
  if (e.target === dlg) dlg.close();
});
window.addEventListener("hashchange", show);
show();
