"use strict";
const page = (id) => document.getElementById(id);
const project = "https://github.com/misaka16180/kedu-desktop";
const website = new URL("./", location.href).href;
const release = project + "/releases/tag/v8.9.0-rc.3";
const base = project + "/releases/download/v8.9.0-rc.3/";
const help = project + "/blob/main/docs/windows.md";
const link = (url, text, cls = "") =>
  '<a target="_blank" rel="noopener" class="' + cls + '" href="' + url + '">' + text + "</a>";
const shotSize = {
  "release-assets.png": [1182, 292],
  "release-check.png": [1356, 258],
  "overview.png": [1336, 886],
  "quit-confirm.png": [520, 213],
};
const shot = (file, alt, caption, cls = "") =>
  '<figure><button type="button" class="zoom" aria-label="放大' +
  alt +
  '" aria-haspopup="dialog"><img width="' +
  shotSize[file][0] +
  '" height="' +
  shotSize[file][1] +
  '" class="' +
  cls +
  '" src="' +
  file +
  '" alt="' +
  alt +
  '"></button><figcaption>' +
  caption +
  " · 点击放大</figcaption></figure>";
const faq = (q, answer) => "<details><summary>" + q + "</summary>" + answer + "</details>";
// This illustration changes only the state of the in-page example.
const appIcon = '<img src="mark.svg" width="18" height="18" alt="" draggable="false">';
const trayPicture = () => {
  const lineIcon = (svg) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    svg +
    "</svg>";
  const caret = lineIcon('<path d="m5 15 7-7 7 7"/>');
  const shield = lineIcon(
    '<path d="M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6Z"/><path d="m8.8 12 2 2 4.6-5"/>',
  );
  const cloud = lineIcon(
    '<path d="M6 18h12a4 4 0 0 0 .5-8 6.7 6.7 0 0 0-12.9-.7A4.4 4.4 0 0 0 6 18Z"/>',
  );
  const wifi = lineIcon(
    '<path d="M3 9a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9 15a4.5 4.5 0 0 1 6 0"/><circle cx="12" cy="18.5" r=".85" fill="currentColor"/>',
  );
  const volume = lineIcon(
    '<path d="M11 5 6 9H3v6h3l5 4ZM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  );
  const mouse = (right) =>
    lineIcon(
      "<path " +
        (right ? 'transform="translate(24 0) scale(-1 1)" ' : "") +
        'd="M10.9 2.4C7.2 2.8 5 5.6 5 9.8h5.9Z"/>' +
        '<rect x="4" y="1.5" width="16" height="21" rx="7.5" stroke-width="1.4"/>' +
        '<path d="M4 10.7h16M12 1.6v9" stroke-width="1.3"/>',
    );
  const arrow = lineIcon('<path d="m9 6 6 6-6 6"/>');
  return (
    '<section class="practice" aria-label="练习操作系统托盘">' +
    '<div class="practice-label"><span>试试系统托盘</span><span>网页模拟 · 不会操作电脑</span></div>' +
    '<div class="tray-lab" data-state="icons"><div class="tray-screen">' +
    '<div class="tray-stage">' +
    '<div class="tray-pop" data-scene="icons menu">' +
    '<span aria-hidden="true">' +
    shield +
    "</span>" +
    '<button class="tray-k" type="button" data-tray="window" aria-label="刻度图标，左键恢复窗口，右键显示菜单" title="刻度 · Codex 工作台"><img class="tray-mark" src="mark.svg" width="24" height="24" alt="" draggable="false"></button>' +
    '<span aria-hidden="true">' +
    cloud +
    "</span>" +
    "</div>" +
    '<span class="tray-point" data-scene="icons">刻度</span>' +
    '<span class="tray-point tray-point-more" data-scene="hidden" hidden>显示隐藏的图标</span>' +
    '<div class="tray-context" data-scene="menu" hidden>' +
    '<button type="button" data-tray="window">打开刻度</button><span aria-label="省略其他菜单项">···</span>' +
    '<button type="button" data-tray="confirm">退出工作台…</button></div>' +
    '<div class="tray-window" data-scene="window" hidden><div><img src="mark.svg" alt="">刻度 · 工作台<button type="button" aria-label="收起示意窗口" data-tray="hidden">×</button></div><img src="overview.png" loading="lazy" alt="已恢复的工作台示意"></div>' +
    '<div class="tray-confirm" data-scene="confirm" hidden><strong>退出工作台？</strong><span>未保存的草稿会丢失。</span><div><button type="button" data-tray="window">取消</button><button type="button" data-tray="off">退出工作台</button></div></div>' +
    '<div class="tray-end" data-scene="off" hidden><strong>工作台已退出</strong><span>系统托盘中已没有刻度图标</span><button type="button" data-tray="icons">再试一次</button></div>' +
    "</div>" +
    '<div class="tray-strip"><button class="tray-more" type="button" data-tray="toggle" title="显示隐藏的图标" aria-label="显示隐藏的图标" aria-expanded="true">' +
    caret +
    "</button>" +
    '<span aria-hidden="true">中</span>' +
    wifi +
    volume +
    '<span aria-hidden="true" class="tray-clock">10:24<br>2026/12/22</span></div>' +
    '</div><div class="tray-how" role="group" aria-label="选择要演示的操作">' +
    '<button type="button" data-tray="icons" aria-pressed="true">' +
    appIcon +
    "<span><b>找到刻度</b>时钟旁没看到？点 <strong>∧</strong> 展开。</span>" +
    arrow +
    "</button>" +
    '<button type="button" data-tray="window" aria-pressed="false">' +
    mouse(false) +
    "<span><b>恢复窗口</b><strong>左键单击</strong>刻度图标。</span>" +
    arrow +
    "</button>" +
    '<button type="button" data-tray="menu" aria-pressed="false">' +
    mouse(true) +
    "<span><b>退出工作台</b><strong>右键</strong>图标，选<strong>「退出工作台…」</strong></span>" +
    arrow +
    "</button>" +
    '</div></div><p class="tray-status" aria-live="polite" aria-atomic="true"></p></section>'
  );
};
function setupTray() {
  const lab = document.querySelector(".tray-lab");
  if (!lab) return;
  const notes = {
    icons: "点击图标或操作名称，试试效果。",
    hidden: "窗口已收起。点时钟旁的 ∧，展开隐藏的图标。",
    window: "窗口已恢复。点示意窗口右上角的 ×，试试收进系统托盘。",
    menu: "图中省略了中间的菜单项。点最下方的「退出工作台…」。",
    confirm: "确认前请保存草稿。点「取消」回到工作台，或试试确认退出。",
    off: "演示结束。退出工作台后，已启用的独立排班仍会运行。",
  };
  const current = {
    hidden: "icons",
    icons: "icons",
    window: "window",
    menu: "menu",
    confirm: "menu",
    off: "menu",
  };
  function render(state, moveFocus = false) {
    if (state === "toggle")
      state = ["icons", "menu"].includes(lab.dataset.state) ? "hidden" : "icons";
    if (!Object.hasOwn(notes, state)) return;
    lab.dataset.state = state;
    for (const scene of lab.querySelectorAll("[data-scene]"))
      scene.hidden = !scene.dataset.scene.split(" ").includes(state);
    const more = lab.querySelector(".tray-more");
    const expanded = state === "icons" || state === "menu";
    more.setAttribute("aria-expanded", String(expanded));
    more.title = expanded ? "收起隐藏图标" : "显示隐藏的图标";
    more.setAttribute("aria-label", more.title);
    more.disabled = state === "off" || state === "confirm";
    for (const choice of lab.querySelectorAll(".tray-how button"))
      choice.setAttribute("aria-pressed", String(choice.dataset.tray === current[state]));
    lab.nextElementSibling.textContent = notes[state];
    if (moveFocus) {
      const target = {
        icons: ".tray-k",
        hidden: ".tray-more",
        window: ".tray-window button",
        menu: ".tray-context [data-tray=confirm]",
        confirm: ".tray-confirm button",
        off: ".tray-end button",
      }[state];
      lab.querySelector(target).focus({ preventScroll: true });
    }
  }
  lab.addEventListener("click", (e) => {
    const button = e.target.closest("button[data-tray]");
    // The simulated menu or dialog can replace the focused button. Keep
    // Escape and Tab usable even when the first action came from the mouse.
    if (button) render(button.dataset.tray, e.detail === 0 || !!button.closest(".tray-stage"));
  });
  lab.querySelector(".tray-k").addEventListener("contextmenu", (e) => {
    e.preventDefault();
    render("menu", true);
  });
  lab.addEventListener("keydown", (e) => {
    if (
      (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) &&
      e.target.closest(".tray-k")
    ) {
      e.preventDefault();
      render("menu", true);
    } else if (e.key === "Escape" && ["confirm", "menu"].includes(lab.dataset.state)) {
      e.preventDefault();
      render(lab.dataset.state === "menu" ? "icons" : "window", true);
    }
  });
  render("icons");
}

const actions = (...items) =>
  '<ol class="how-list">' + items.map((item) => "<li>" + item + "</li>").join("") + "</ol>";
const warning = faq(
  "提示「不常下载」或「未知发布者」",
  "<p>本版没有发布者数字签名。请先确认下载来源。</p>" +
    actions(
      "<strong>浏览器提醒不常下载</strong>，确认来自本项目后，可选<strong>「保留」</strong>。",
      "<strong>SmartScreen 仅提示应用未被识别</strong>，核对一致且信任来源后，可点<strong>「更多信息 → 仍要运行」</strong>。想自己编译可选<a href='#build-1'>自己构建</a>。",
      "<strong>提示具体威胁或单位策略阻止</strong>，请先停止运行，按" +
        link(help, "分情况操作指南") +
        "处理。",
    ),
);
const missing = faq(
  "KEDU.exe 消失了，或被报告为病毒",
  actions(
    "先确认拿到的是以 <strong>Windows-x64.zip</strong> 结尾的压缩包，或已成功构建的文件夹。",
    "在<strong>「Windows 安全中心 → 保护历史记录」</strong>或杀毒软件隔离区，查看文件名和检测名称。",
    "<strong>还不确定</strong>就保留隔离，联系厂商复核。<strong>确认误报后</strong>，可只对该文件选择「在设备上允许」或单文件信任。若文件已删除，再解压核对过的 ZIP。",
  ) +
    "<p>" +
    link(help, "查看还原和误报说明 ↗") +
    "</p>",
);
const packageName = (build) => "Kedu-8.9.0-rc.3-" + (build ? "Source" : "Windows-x64") + ".zip";
function steps(build) {
  const file = packageName(build);
  const mirror = build
    ? "https://pan.quark.cn/s/a70eed7bc798"
    : "https://pan.quark.cn/s/438b7b6ae429";
  const folder = build ? "02 源码版（自己构建）" : "01 Windows 免安装版（推荐）";
  return [
    [
      "选文件",
      build ? "下载带脚本的源码包" : "下载 Windows 免安装包",
      "<p>任选一个渠道，下载 <strong>" +
        file +
        "</strong>。</p>" +
        '<div class="sources">' +
        link(base + file, "GitHub 直接下载 ↓", "download") +
        '<a class="download mirror" aria-describedby="funding" href="' +
        mirror +
        '" rel="sponsored noopener noreferrer" target="_blank">夸克网盘 ↗</a></div>' +
        '<p class="funding" id="funding">在夸克打开<strong>「' +
        folder +
        '」</strong>，下载里面的 ZIP。<br>通过夸克转存，我可能获得推广收益。<button type="button" data-support hidden>作者有话说</button></p>' +
        "<p>从" +
        link(release, "GitHub 发布页") +
        "手动找文件时，展开 <strong>Assets</strong>，认准 <strong>" +
        (build
          ? "Source.zip</strong> 结尾的附件。请跳过自动生成的「Source code」。"
          : "Windows-x64.zip</strong> 结尾的附件。") +
        "</p>" +
        shot("release-assets.png", "GitHub 发布附件列表", "GitHub 发布页实拍") +
        warning,
    ],
    [
      "核对",
      "文件和发布页一致吗？",
      "<p>请选择 <strong>" +
        file +
        "</strong>，校验一致后再继续。</p>" +
        '<div class="check-box" data-verify="' +
        (build ? "build" : "win") +
        '"></div>' +
        faq(
          "查看核对结果示例",
          shot(
            "release-check.png",
            "Windows 包校验结果",
            "Windows 包实测截图 · 源码包会显示 Source.zip",
          ),
        ) +
        faq(
          "手册和文件名的版本号不同，下载错了吗？",
          "<p>首次发布的两个 <strong>RC3</strong> 压缩包中，《使用说明》开头误写成了 RC1。请核对<strong>原始 ZIP</strong>。若校验一致，无需重新下载。" +
            link(project + "/blob/main/Codex%20Bridge/使用说明.md", "查看更正后的手册 ↗") +
            "</p>",
        ) +
        faq(
          "如何用 PowerShell 手动核对？",
          "<p>打开" +
            link(base + "SHA256SUMS.txt", "校验清单") +
            '，在下载目录的 PowerShell 中运行下面这条命令，逐位对照<strong>同名文件</strong>的 SHA-256。</p><pre class="logs">Get-FileHash -Algorithm SHA256 -LiteralPath \'.\\' +
            file +
            "'</pre>",
        ),
    ],
    build
      ? [
          "构建",
          "双击 Build-KEDU.bat",
          actions(
            "右键源码 ZIP，选<strong>「全部解压」</strong>，打开 <strong>kedu-desktop</strong> 文件夹。",
            '核实并信任源码后，双击 <strong class="filename">Build-KEDU.bat</strong>。保留同目录的文件，首次构建需要联网。',
            "等到显示 <strong>[6/6] 构建完成</strong>，进入自动打开的结果目录。",
          ) +
            '<div class="build-route"><strong>手动找文件</strong><span>构建结果</span><i>›</i><span>本次生成的目录</span><i>›</i><span>KEDU</span><i>›</i><b>' +
            appIcon +
            " KEDU.exe</b></div>" +
            "<p>自己构建的 EXE 摘要可能和发布版不同。</p>" +
            faq(
              "查看构建过程的 6 步提示",
              '<figure><pre class="logs">[1/6] Preparing a verified, private Python runtime...\n[2/6] 检查源码，准备 Node.js 24。首次构建需要联网。\n[3/6] 按锁定版本安装前端依赖。\n[4/6] 编译桌面工作台，生成图标。请保留系统自带的 Edge。\n[5/6] 打包并在空配置下自检。\n<em>[6/6] 构建完成。请打开 KEDU 文件夹，双击 KEDU.exe。</em></pre><figcaption>RC3 源码包实测日志节选 · 此次约 54 秒，耗时取决于网络和电脑</figcaption></figure>',
            ) +
            faq(
              "构建没有完成",
              "<p>记下停住的<strong>步骤编号</strong>，查看" +
                link(help + "#build", "构建问题对照表") +
                "。</p>",
            ),
        ]
      : [
          "解压",
          "先解压整个文件夹",
          actions(
            "右键 Windows ZIP，选<strong>「全部解压」</strong>。选择你能写入的本机目录。",
            "打开解压后的 <strong>KEDU</strong> 文件夹。请保留所有子目录。",
          ) +
            '<figure><div class="list">' +
            '<div class="item"><i class="folder"></i><b>Codex Bridge</b>工作台和后台</div>' +
            '<div class="item"><i class="folder"></i><b>runtime</b>运行库</div>' +
            '<div class="item"><i class="folder"></i><b>support</b>自检程序</div>' +
            '<div class="item selected"><img src="mark.svg" alt=""><b>KEDU.exe</b>双击这个文件</div>' +
            '<div class="item"><b>README.md</b>快速入门</div></div><figcaption>免安装包目录示意 · 节选自真实文件清单</figcaption></figure>' +
            '<p class="guide-tip"><strong>看不到 .exe？</strong> 如果系统隐藏了扩展名，找名称为 <strong>KEDU</strong>、类型为<strong>「应用程序」</strong>的文件。请勿在 ZIP 预览里运行。</p>' +
            missing,
        ],
    [
      "打开",
      "双击 KEDU.exe",
      actions(
        '先登录 <strong>Codex</strong>，再进入 <strong>KEDU</strong> 文件夹，双击 <strong class="filename">' +
          appIcon +
          " KEDU.exe</strong>。",
        "在<strong>「用量总览」</strong>查看套餐和额度，进入<strong>「会话」</strong>找一段已有对话。",
      ) +
        shot("overview.png", "刻度用量总览", "示例数据 · 实际额度以账号返回值为准", "tall") +
        "<p>还没准备好连接本机账号？" +
        link(website + "try.html", "用示例数据体验 ↗") +
        "</p>" +
        faq(
          "怎样添加桌面快捷方式？",
          "<p><strong>右键 KEDU.exe</strong>，选<strong>「发送到 → 桌面快捷方式」</strong>。没有「发送到」时先点<strong>「显示更多选项」</strong>。保留原文件夹。</p>",
        ) +
        warning +
        missing +
        faq(
          "打不开工作台",
          "<p>先检查<strong>文件夹是否完整</strong>。系统缺少 WebView2 时，从" +
            link("https://developer.microsoft.com/microsoft-edge/webview2/", "微软官网") +
            "安装 <strong>Evergreen Runtime</strong>。读取真实记录需要可用的本机 Codex CLI。</p>",
        ),
    ],
    [
      "托盘",
      "收起窗口、恢复与退出",
      "<p>点窗口右上角的 <strong>×</strong>，刻度会收进<strong>系统托盘</strong>，就在屏幕右下角的时钟旁。</p>" +
        trayPicture() +
        '<p class="guide-tip"><strong>退出工作台后，排班仍会运行。</strong><br>请先保存草稿。要暂停投递，在<strong>「用量总览」</strong>点<strong>「暂停排班」</strong>并确认。此操作对本机所有账号生效，已入队的消息不受影响。</p>' +
        faq(
          "系统托盘里找不到刻度怎么办？",
          "<p>系统托盘里有<strong>上箭头 ∧</strong> 时，点它展开隐藏图标。" +
            link(
              "https://support.microsoft.com/zh-cn/windows/experience/personalization/customize-the-taskbar-in-windows",
              "微软的系统托盘说明 ↗",
            ) +
            "</p>" +
            "<p><strong>恢复窗口</strong>　再次打开桌面快捷方式或 <strong>KEDU.exe</strong>。</p><p><strong>从窗口退出</strong>　选<strong>「设置 → 窗口与托盘 → 退出工作台」</strong>。</p>",
        ) +
        faq(
          "退出时会看到什么？",
          "<p>选<strong>「取消」</strong>保留窗口和托盘图标。确认<strong>「退出工作台」</strong>后，未保存的草稿会丢失。</p>" +
            shot("quit-confirm.png", "退出工作台确认框", "桌面版退出确认框 · 隔离环境实测"),
        ) +
        faq(
          "旧版退出时提示「无法打开刻度」",
          "<p>RC3 已修复退出时的误报。检查<strong>桌面快捷方式</strong>是否仍指向旧目录。打开工作台时若遇到错误，请按启动提示排查。</p>",
        ),
    ],
  ];
}
const dlg = page("guide-shot");
function show(event) {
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
  const retry = page("retry-file"),
    next = page("next");
  retry.hidden = true;
  next.hidden = false;
  const box = page("content").querySelector("[data-verify]");
  if (box) {
    if (window.KeduVerify?.mount)
      window.KeduVerify.mount(box, (state, href) => {
        const blocked = state === "busy" || state === "warn";
        retry.hidden = !blocked;
        retry.disabled = state === "busy";
        retry.textContent = retry.disabled ? "正在核对…" : "重新选文件";
        next.hidden = blocked;
        const open = state === "match" && href === "#win-4";
        next.href = open ? href : address(pos + 1);
        next.textContent = "下一步 · " + (open ? "打开" : stages[pos + 1][0]) + " →";
      });
    else box.innerHTML = link(website + "#verify", "前往官网核对文件 ↗", "download");
  }
  if (pos === 4) setupTray();
  page("prev").hidden = pos === 0;
  page("prev").href = address(Math.max(pos - 1, 0));
  page("next").href = pos < 4 ? address(pos + 1) : "try.html";
  page("next").textContent = pos < 4 ? "下一步 · " + stages[pos + 1][0] + " →" : "体验工作台 ↗";
  if (dlg.open) dlg.close();
  document.title = stages[pos][1] + " · 刻度 Windows 指南";
  if (parsed) page("title").focus({ preventScroll: true });
  // Keep the step switcher in view on phones without replaying the cover.
  if (event && pos > 0 && matchMedia("(max-width: 850px)").matches) {
    page("steps").scrollIntoView({ block: "start" });
  } else {
    window.scrollTo(0, 0);
  }
}
// Only the image pane scrolls. Keep close and size controls within reach.
const large = page("large");
const pane = document.createElement("div");
pane.className = "shot-pane";
pane.tabIndex = 0;
pane.setAttribute("role", "region");
pane.setAttribute("aria-label", "截图，可用方向键滚动");
dlg.append(pane);
pane.append(large);
const sizeButton = document.createElement("button");
sizeButton.type = "button";
sizeButton.setAttribute("aria-controls", "large");
dlg.querySelector("form").append(sizeButton);
function showSizeChoice() {
  if (!dlg.open) return;
  sizeButton.hidden =
    large.naturalWidth <= pane.clientWidth && large.naturalHeight <= pane.clientHeight;
}
large.addEventListener("load", showSizeChoice);
new ResizeObserver(showSizeChoice).observe(pane);
function fitShot(fit) {
  pane.classList.toggle("fit", fit);
  sizeButton.textContent = fit ? "查看原尺寸" : "查看全图";
  pane.scrollTo(0, 0);
  showSizeChoice();
}
sizeButton.addEventListener("click", () => fitShot(!pane.classList.contains("fit")));
page("content").addEventListener("click", (e) => {
  const image = e.target.closest("button.zoom")?.querySelector("img");
  if (!image) return;
  large.src = image.src;
  large.alt = image.alt;
  dlg.showModal();
  fitShot(false);
});
dlg.addEventListener("click", (e) => {
  if (e.target === dlg) dlg.close();
});
page("retry-file").addEventListener("click", () => page("file")?.click());
window.addEventListener("hashchange", show);
show();
