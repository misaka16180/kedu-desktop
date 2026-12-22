"use strict";
const page = (id) => document.getElementById(id);
const project = "https://github.com/misaka16180/kedu-desktop";
const website = new URL("./", location.href).href;
const release = project + "/releases/tag/v8.9.0-rc.5";
const base = project + "/releases/download/v8.9.0-rc.5/";
const help = project + "/blob/main/docs/windows.md";
const link = (url, text, cls = "") =>
  '<a target="_blank" rel="noopener" class="' + cls + '" href="' + url + '">' + text + "</a>";
const shotSize = {
  "release-assets.png": [1555, 411],
  "release-check.png": [1550, 249],
  "overview.png": [1336, 886],
  "resume.png": [1336, 886],
  "first-rule.png": [1336, 886],
  "bridge-guide.png": [1336, 886],
  "bridge-activate.png": [1336, 886],
  "bridge-verified.png": [1336, 886],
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
    '<button class="tray-k" type="button" data-tray="window" aria-label="ChatContinue 图标，左键恢复窗口，右键显示菜单" title="ChatContinue"><img class="tray-mark" src="mark.svg" width="24" height="24" alt="" draggable="false"></button>' +
    '<span aria-hidden="true">' +
    cloud +
    "</span>" +
    "</div>" +
    '<span class="tray-point" data-scene="icons">ChatContinue</span>' +
    '<span class="tray-point tray-point-more" data-scene="hidden" hidden>显示隐藏的图标</span>' +
    '<div class="tray-context" data-scene="menu" hidden>' +
    '<button type="button" data-tray="window">打开 ChatContinue</button><span aria-label="省略其他菜单项">···</span>' +
    '<button type="button" data-tray="confirm">退出工作台…</button></div>' +
    '<div class="tray-window" data-scene="window" hidden><div><img src="mark.svg" alt="">ChatContinue<button type="button" aria-label="收起示意窗口" data-tray="hidden">×</button></div><img src="overview.png" loading="lazy" alt="已恢复的工作台示意"></div>' +
    '<div class="tray-confirm" data-scene="confirm" hidden><strong>退出工作台？</strong><span>未保存的草稿会丢失。</span><div><button type="button" data-tray="window">取消</button><button type="button" data-tray="off">退出工作台</button></div></div>' +
    '<div class="tray-end" data-scene="off" hidden><strong>工作台已退出</strong><span>系统托盘中已没有 ChatContinue 图标</span><button type="button" data-tray="icons">再试一次</button></div>' +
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
    "<span><b>找到 ChatContinue</b>时钟旁没看到？点 <strong>∧</strong> 展开。</span>" +
    arrow +
    "</button>" +
    '<button type="button" data-tray="window" aria-pressed="false">' +
    mouse(false) +
    "<span><b>恢复窗口</b><strong>左键单击</strong> ChatContinue 图标。</span>" +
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
  "ChatContinue.exe 消失了，或被报告为病毒",
  actions(
    "先确认拿到的是以 <strong>Windows-x64.zip</strong> 结尾的压缩包，或已成功构建的文件夹。",
    "在<strong>「Windows 安全中心 → 保护历史记录」</strong>或杀毒软件隔离区，查看文件名和检测名称。",
    "<strong>还不确定</strong>就保留隔离，联系厂商复核。<strong>确认误报后</strong>，可只对该文件选择「在设备上允许」或单文件信任。若文件已删除，再解压核对过的 ZIP。",
  ) +
    "<p>" +
    link(help, "查看还原和误报说明 ↗") +
    "</p>",
);
const packageName = (build) => "ChatContinue-8.9.0-rc.5-" + (build ? "Source" : "Windows-x64") + ".zip";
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
        '」</strong>，选择带 <strong>rc.5</strong> 的 ZIP。若网盘暂未同步，请用 GitHub。<br>通过夸克转存，我可能获得推广收益。<button type="button" data-support hidden>作者有话说</button></p>' +
        "<p>从" +
        link(release, "GitHub 发布页") +
        "手动找文件时，展开 <strong>Assets</strong>，认准 <strong>" +
        (build
          ? "Source.zip</strong> 结尾的附件。请跳过自动生成的「Source code」。"
          : "Windows-x64.zip</strong> 结尾的附件。") +
        "</p>" +
        shot("release-assets.png", "官网下载选择", "左侧直接使用，右侧从源码构建，两种都已含插件") +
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
          "查看官网核对入口",
          shot(
            "release-check.png",
            "官网文件核对区",
            "选原始 ZIP，无需解压，文件留在本机",
          ),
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
          "双击 Build-ChatContinue.bat",
          actions(
            "右键源码 ZIP，选<strong>「全部解压」</strong>，打开含构建脚本的源码目录。",
            '核实并信任源码后，双击 <strong class="filename">Build-ChatContinue.bat</strong>。保留同目录的文件，首次构建需要联网。',
            "等到显示 <strong>[6/6] 构建完成</strong>，进入自动打开的结果目录。",
          ) +
            '<div class="build-route"><strong>手动找文件</strong><span>构建结果</span><i>›</i><span>本次生成的目录</span><i>›</i><span>ChatContinue</span><i>›</i><b>' +
            appIcon +
            " ChatContinue.exe</b></div>" +
            "<p>自己构建的 EXE 摘要可能和发布版不同。</p>" +
            faq(
              "查看构建过程的 6 步提示",
              '<figure><pre class="logs">[1/6] Preparing a verified, private Python runtime...\n[2/6] 检查源码，准备 Node.js 24。首次构建需要联网。\n[3/6] 按锁定版本安装前端依赖。\n[4/6] 编译桌面工作台，生成图标。请保留系统自带的 Edge。\n[5/6] 打包并在空配置下自检。\n<em>[6/6] 构建完成。请打开 ChatContinue 文件夹，双击 ChatContinue.exe。</em></pre><figcaption>构建流程示意 · 以实际输出为准</figcaption></figure>',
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
            "打开解压后的 <strong>ChatContinue</strong> 文件夹。请保留所有子目录。",
          ) +
            '<figure><div class="list">' +
            '<div class="item"><i class="folder"></i><b>Codex Bridge</b>工作台和后台</div>' +
            '<div class="item"><i class="folder"></i><b>runtime</b>运行库</div>' +
            '<div class="item"><i class="folder"></i><b>support</b>自检程序</div>' +
            '<div class="item selected"><img src="mark.svg" alt=""><b>ChatContinue.exe</b>双击这个文件</div>' +
            '<div class="item"><b>README.md</b>快速入门</div></div><figcaption>免安装包目录示意 · 节选自真实文件清单</figcaption></figure>' +
            '<p class="guide-tip"><strong>看不到 .exe？</strong> 如果系统隐藏了扩展名，找名称为 <strong>ChatContinue</strong>、类型为<strong>「应用程序」</strong>的文件。请勿在 ZIP 预览里运行。</p>' +
            missing,
        ],
    [
      "打开",
      "双击 ChatContinue.exe",
      actions(
        '先登录 <strong>Codex</strong>，再进入 <strong>ChatContinue</strong> 文件夹，双击 <strong class="filename">' +
          appIcon +
          " ChatContinue.exe</strong>。",
        "首页是<strong>「续跑中心」</strong>。首次使用默认关闭，点<strong>「设置自动续跑」</strong>，选好要继续的主会话。",
      ) +
        '<div class="flow-jump"><a class="download" href="#resume-1">现在设置续跑 →</a><a href="#bridge-1">还要收发子代理消息？</a></div>' +
        shot("resume.png", "ChatContinue 续跑中心", "已开启规则的示例 · 当前有一条任务等待核验", "tall") +
        "<p>还没准备好连接本机账号？" +
        link(website + "try.html", "用示例数据体验 ↗") +
        "</p>" +
        faq(
          "怎样添加桌面快捷方式？",
          "<p><strong>右键 ChatContinue.exe</strong>，选<strong>「发送到 → 桌面快捷方式」</strong>。没有「发送到」时先点<strong>「显示更多选项」</strong>。保留原文件夹。</p>",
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
      "<p>点窗口右上角的 <strong>×</strong>，ChatContinue 会收进<strong>系统托盘</strong>，就在屏幕右下角的时钟旁。</p>" +
        trayPicture() +
        '<p class="guide-tip"><strong>退出工作台后，排班仍会运行。</strong><br>请先保存草稿。要暂停投递，在<strong>「续跑中心」</strong>点<strong>「暂停排班」</strong>并确认。此操作对本机所有账号生效，已入队的消息不受影响。</p>' +
        faq(
          "系统托盘里找不到 ChatContinue 怎么办？",
          "<p>系统托盘里有<strong>上箭头 ∧</strong> 时，点它展开隐藏图标。" +
            link(
              "https://support.microsoft.com/zh-cn/windows/experience/personalization/customize-the-taskbar-in-windows",
              "微软的系统托盘说明 ↗",
            ) +
            "</p>" +
            "<p><strong>恢复窗口</strong>　再次打开桌面快捷方式或 <strong>ChatContinue.exe</strong>。</p><p><strong>从窗口退出</strong>　选<strong>「设置 → 窗口与托盘 → 退出工作台」</strong>。</p>",
        ) +
        faq(
          "退出时会看到什么？",
          "<p>选<strong>「取消」</strong>保留窗口和托盘图标。确认<strong>「退出工作台」</strong>后，未保存的草稿会丢失。</p>" +
            shot("quit-confirm.png", "退出工作台确认框", "桌面版退出确认框 · 隔离环境实测"),
        ) +
        faq(
          "旧版退出时误报无法打开工作台",
          "<p>新版已修复退出时的误报。检查<strong>桌面快捷方式</strong>是否仍指向旧目录。打开工作台时若遇到错误，请按启动提示排查。</p>",
        ),
    ],
  ];
}
function resumeSteps() {
  return [
    [
      "准备", "只让选中的会话继续",
      "<p>例如今晚在剪片，担心额度半夜用完。可以只给这条主会话开续跑，其他会话保持原样。</p>" +
      actions(
        "打开并登录 <strong>Codex</strong>，确认这条会话已存在。还没有 ChatContinue？先看<a href='#win-1'>下载安装</a>。",
        "在 ChatContinue 的<strong>「续跑中心」</strong>点<strong>「设置自动续跑」</strong>。也可到「自动续跑」打开快速设置。",
      ) +
      '<div class="flow-jump">' + link(website + "try.html#setup", "在空白示例里试一次 ↗", "download") + '</div>' +
      '<p class="guide-tip"><strong>只用自动续跑，无需另装插件。</strong>收发子代理消息，或想随 Codex 加载消息桥时，再看<a href="#bridge-1">插件指南</a>。</p>' +
      faq("已经设置过全局规则？", "<p>点「自动续跑」查看已保存范围。只希望某一条继续时，保持总开关开启，关闭两项全局触发条件，再给目标主会话单独开启条件。也要检查其他单独规则。保存前会列出受影响的安排。</p>"),
    ],
    [
      "选会话", "先核对标题和会话 ID",
      actions(
        "首次设置选择<strong>「只保护一条已有主会话」</strong>。点「选择已有会话」，可搜索标题、ID 或会话链接。",
        "选择目标，核对名称和 <strong>ID</strong>。如果有同名会话，用完整 ID 区分。",
        "想让当前账号符合条件的新旧主会话都参与，才选<strong>「全部符合条件的主会话」</strong>。",
      ) +
      shot("first-rule.png", "单会话快速设置", "示例 · 当前选择只生成草稿", "tall") +
      "<p>子代理和 Goal 不参加自动续跑。只想定时发一条消息，用「新建排班」。</p>",
    ],
    [
      "选条件", "什么时候发「继续」",
      actions(
        "<strong>额度恢复</strong>　按账号实际提供的窗口核验。门槛为 5% 时，剩余 5% 仍会等，超过 5% 才满足这一项。只提供周额度就只核对周额度。",
        "<strong>网络中断</strong>　需确认当前轮次已失败，至少等 90 秒。客户端还在重连、会话已有新进展或用户主动取消时，不会重复发。",
        "点<strong>「生成单会话草稿」</strong>。下方可修改唤醒消息、门槛和随机等待。默认消息是<strong>「继续」</strong>。",
      ) +
      '<p class="guide-tip">想知道还能用多久？在<strong>「额度预测」</strong>看趋势。实际投递前会重新核验，预测值不触发发送。</p>' +
      faq("使用 CC Switch 或其他渠道", "<p>可识别的 CC Switch 官方保护会取更严格的门槛。第三方的限额需有可信的恢复时间。余额不足、权限受限和媒体不兼容请先处理原因。</p>") +
      faq("担心会话只排队没启动", "<p>到全局规则的「入队后如何唤醒」选择<strong>排队 20 秒仍未启动时打开</strong>。满足核验条件时最多打开原会话一次，Codex 可能切到前台。</p>"),
    ],
    [
      "保存", "确认生效，再离开电脑",
      actions(
        "点<strong>「核对并保存」</strong>，查看保存后范围、消息、触发条件及受影响的任务。确认无误后点<strong>「确认保存」</strong>。",
        "回<strong>「续跑中心」</strong>，确认显示<strong>正在监听会话中断</strong>和预期范围。后台暂停或未运行时，先恢复排班或启动后台。",
        "保持电脑唤醒、Codex 可用，ChatContinue 可以<a href='#win-5'>收进系统托盘</a>。自动续跑会提交新消息，可能消耗额度并执行工具。",
      ) +
      '<p class="guide-tip"><strong>开规则前就中断了？</strong>在「自动续跑 → 已中断」选中原会话。若显示可接管，点<strong>「接管这一次中断」</strong>并确认。条件已满足时可能立即投递。</p>' +
      shot("resume.png", "续跑中心和运行状态", "示例 · 倒计时是下次核验时间", "tall"),
    ],
    [
      "查结果", "它真的开始工作了吗？",
      actions(
        "<strong>等待条件</strong>　点倒计时或打开「任务记录」，查看原因和下次核验。时间到了会先检查条件。",
        "<strong>已入队或待确认</strong>　点「查原回执」。若消息仍在排队，可以打开原会话。不要再发一条。",
        "<strong>已启动</strong>　已找到对应的新轮次。<strong>已核实执行</strong>表示已观察到回复或工具操作。<strong>轮次结束</strong>后还要回原会话核对交付结果。",
      ) +
      '<div class="flow-jump">' + link(website + "try.html#jobs", "查看示例任务记录 ↗", "download") + '<a href="#bridge-1">配置子代理收件 →</a></div>' +
      faq("怎样临时暂停？", "<p>「续跑中心 → 暂停排班」对本机所有账号生效，已入队的消息不受影响。退出工作台不会停止独立排班。每次中断只安排一次自动投递，同会话 30 分钟最多一次，本机 24 小时最多 12 次。</p>"),
    ],
  ];
}
function bridgeSteps() {
  return [
    [
      "准备", "工作台提示未安装，要怎么选？",
      "<p>只想<strong>自动续跑、定时留言、预测额度或给主会话发消息</strong>，可以点「暂不安装」。让 Codex 加载消息桥或让子代理收件时才需要 ChatContinue Bridge。</p>" +
      actions(
        "先把工作台放到固定位置。文件名带 <strong>rc.5</strong> 的免安装版和源码构建结果都含插件。已有可用接入时无需重复安装。",
        "点<strong>「续跑中心 → 配置 Bridge 插件」</strong>。若显示「未安装」，选<strong>「自动准备插件」</strong>，核对工作台与 Codex 配置目录后确认。",
      ) + shot("bridge-guide.png", "工作台检测到插件未安装", "准备只添加本机插件源，下一步由你启用", "tall") +
      '<div class="flow-jump">' + link(website + "try.html#settings", "在线演练插件配置 ↗", "download") + '</div>' +
      faq("我想手动安装", "<p>双击 <strong>codex-plugin → Bridge.cmd</strong>，选 <strong>1</strong> 准备插件，再到 Codex 手动安装。若使用单独下载的插件，先按提示选择同版 ChatContinue.exe。"+ link(base + "ChatContinue-8.9.0-rc.5-Bridge.zip", "下载 ChatContinue Bridge ↓") + "</p>"),
    ],
    [
      "启用", "任选一种方式手动启用",
      '<p><strong>在 Codex 里</strong>　打开「插件」，在「ChatContinue · 本机」找到<strong>「ChatContinue Bridge」</strong>，选择安装。若已安装但停用，请在「已安装」中打开开关。</p>' +
      '<p><strong>在 ChatContinue 里</strong>　如果看不到本机插件源，点<strong>「手动安装并启用」</strong>，看清提示再确认。也可在 Bridge.cmd 里选 <strong>4</strong> 并输入 <strong>Y</strong>。</p>' +
      shot("bridge-activate.png", "选择启用方式", "完成一种即可，不用两边都装", "tall") +
      '<p class="guide-tip">插件加载后，可能恢复已启用的排班和接入。暂不希望投递时，请先暂停排班、停用相关入口。</p>' +
      faq("要随 Codex 启动工作台吗？", "<p>在 ChatContinue 的<strong>「设置 → 窗口与托盘」</strong>开启「随 Bridge 插件启动」。下次 Codex 加载插件时，ChatContinue 会在系统托盘待命。不会设置 Windows 开机启动。</p>"),
    ],
    [
      "检查", "确认消息桥可用",
      actions(
        "回到 ChatContinue，点<strong>「重新检测」</strong>或<strong>「运行自检」</strong>。也可以在 Bridge.cmd 输入 <strong>2</strong>。自检使用空白配置，不发测试消息。",
        "在 Codex 当前会话的工具列表中查看 <strong>bridge_status</strong>。若未加载，保存手头工作后重新打开 Codex。",
        "在 ChatContinue 的<strong>「子代理」</strong>选择已有主会话，再选直属子代理。消息进入信箱后，还需代理加载工具并主动领取。",
      ) + shot("bridge-verified.png", "ChatContinue 自检通过", "已核对本机注册和 4 个工具。外部接入需单独授权", "tall") +
      '<div class="flow-jump">' + link(website + "try.html#agents", "体验子代理信箱 ↗", "download") + link(project + "/blob/main/docs/bridge.md", "外部程序接入说明 ↗") + '</div>' +
      faq("升级、换目录或卸载？", "<p>先用<strong>旧程序目录</strong>的 Bridge.cmd 选 <strong>3 → Y</strong>，保留原授权和排班。需要切换时，再回到新版准备、手动启用并自检。"+ link(project + "/tree/main/codex-plugin", "完整插件说明 ↗") + "</p>"),
    ],
  ];
}
const dlg = page("guide-shot");
function show(event) {
  const parsed = /^#(win|build|resume|bridge)-([1-5])$/.exec(location.hash);
  const kind = parsed ? parsed[1] : "win";
  const stages = kind === "resume" ? resumeSteps() : kind === "bridge" ? bridgeSteps() : steps(kind === "build");
  const pos = parsed ? Math.min(stages.length, Number(parsed[2])) - 1 : 0;
  page("steps").dataset.size = String(stages.length);
  page("steps").nextElementSibling.href = project + (kind === "bridge" ? "/tree/main/codex-plugin" :
    kind === "resume" ? "/blob/main/Codex%20Bridge/使用说明.md" : "/blob/main/docs/windows.md");
  const address = (i) => "#" + kind + "-" + (i + 1);
  for (const k of ["win", "build", "resume", "bridge"]) page(k).setAttribute("aria-current", String(kind === k));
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
    ({win:"Windows 免安装包", build:"本机构建", resume:"自动续跑", bridge:"ChatContinue Bridge"})[kind] +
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
  if (pos === 4 && ["win", "build"].includes(kind)) setupTray();
  page("prev").hidden = pos === 0;
  page("prev").href = address(Math.max(pos - 1, 0));
  const more = pos + 1 < stages.length;
  const installed = kind === "win" || kind === "build";
  next.href = more ? address(pos + 1) : installed ? "#resume-1" :
    kind === "resume" ? "try.html#setup" : "try.html#agents";
  next.textContent = more ? "下一步 · " + stages[pos + 1][0] + " →" :
    installed ? "设置自动续跑 →" : kind === "resume" ? "试着配置 ↗" : "体验子代理 ↗";
  if (dlg.open) dlg.close();
  document.title = stages[pos][1] + " · ChatContinue Windows 指南";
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
