"use strict";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// Same opening snapshot as the simulated workbench. Only the dashed future
// depends on the slider. Compare times before rounding any displayed values.
const range = $("#rate"),
  remaining = 62,
  untilReset = 134;
const samples = [
  75.8, 75.7, 75, 75, 75, 74, 73, 73, 73, 73, 73, 72, 71, 71, 71, 71, 70, 70, 69, 68, 68, 68, 68, 68,
  67, 66, 65, 65, 65, 64, 64, 64, 63, 63, 62, 62,
];
const yAt = (value) => 73 - (45 * value) / remaining;
const historyPath = samples
  .map(
    (n, i) =>
      (i ? "L" : "M") + (2 + (146 * i) / (samples.length - 1)).toFixed(2) + " " + yAt(n).toFixed(2),
  )
  .join("");
$("#history").setAttribute("d", historyPath);
function duration(min) {
  return (min >= 60 ? Math.floor(min / 60) + " 小时 " : "") + (min % 60 ? (min % 60) + " 分钟" : "");
}
function updateForecast() {
  const rate = Number(range.value);
  const minutes = (remaining * 60) / rate;
  const left = Math.max(0, remaining - (rate * untilReset) / 60);
  const x = 148 + 327 * Math.min(1, minutes / untilReset),
    y = yAt(left);
  const future = "L" + x.toFixed(2) + " " + y.toFixed(2);
  const early = minutes < untilReset;
  const balance = left > 0 && left < 1 ? "重置前剩不到 1%" : "重置前约剩 " + Math.round(left) + "%";
  const status = early ? "约 " + duration(Math.round(minutes)).trim() + "后用完" : "预计可用到重置";
  const extra = early
    ? untilReset - minutes < 1
      ? "提前不到 1 分钟"
      : "提前约 " + Math.round(untilReset - minutes) + " 分钟"
    : balance;
  $("#speed").textContent = rate.toFixed(1) + "% / 小时";
  range.setAttribute("aria-valuetext", "每小时消耗 " + rate + "%");
  range.style.setProperty("--fill", (100 * (rate - 1)) / 64 + "%");
  $("#result").textContent = status;
  $("#balance").textContent = extra;
  $("#prediction").textContent = status + "，" + extra;
  $(".preview").classList.toggle("tight", early);
  $("#projection").setAttribute("d", "M148 28" + future);
  $("#area").setAttribute("d", historyPath + future + "V73H2Z");
  $("#tip").setAttribute("cx", x);
  $("#tip").setAttribute("cy", y);
}
range.addEventListener("input", updateForecast);
updateForecast();
function navOpen(val) {
  $("#nav-toggle").setAttribute("aria-expanded", String(val));
  $("#nav-toggle").setAttribute("aria-label", val ? "收起导航" : "展开导航");
  $("#navigation").classList.toggle("menu-open", val);
}
$("#nav-toggle").onclick = () => navOpen(!$("#navigation").classList.contains("menu-open"));
addEventListener("click", (e) => {
  if (!e.target.closest("#nav-toggle")) navOpen(false);
});
addEventListener("focusin", (e) => {
  if (!e.target.closest("#navigation,#nav-toggle")) navOpen(false);
});
const frame = $("iframe");
$("#restart").onclick = () => {
  requested = "";
  frame.src = frame.getAttribute("src");
  markJourney("home");
};
const tips = {
  home: "点击柱子查看这个时段的用量，或打开「实时用量」看速率变化。",
  chat: "在「把采访剪成一分钟短片」里发送「继续」，再点「查回执」，看看接下来怎么剪。",
  plan: "选一个会话，设置时间和内容，保存后在「任务记录」中试着暂停或撤销。",
  auto: "把额度门槛改为 10%，再点「核对并保存」，看看会影响哪些会话。",
  agents: "选中采访短片，打开「字幕校对」的信箱，或者试着创建一个新的子代理。",
  access: "试着把一个会话绑定到自定义别名。这里不会开放端口，也不会创建真实密钥。",
};

const journeys = $$("#journeys button");
let requested = "";
function markJourney(key) {
  if (typeof key !== "string" || !/^[a-z]+$/.test(key)) return;
  const group =
    {
      realtime: "home",
      sessions: "home",
      requests: "home",
      hours: "home",
      models: "home",
      usage: "home",
      activity: "plan",
      jobs: "plan",
    }[key] || key;
  for (const s of journeys) s.setAttribute("aria-pressed", String(s.dataset.key === group));
  $(".hint").textContent = tips[key] || "可在工作台里切换功能，或在这里选一个新的体验场景。";
  for (const link of $$(".open-demo")) link.href = "try.html#" + key;
}
function showJourney(key) {
  markJourney(key);
  requested = key;
  if (frame.contentWindow && frame.contentDocument?.querySelector("#root .app")) {
    frame.contentWindow.postMessage({ keduPage: key }, location.origin);
    requested = "";
  } else frame.loading = "eager";
}
for (const btn of journeys) btn.onclick = () => showJourney(btn.dataset.key);
function syncTheme() {
  if (location.origin === "null") return;
  frame.contentWindow?.postMessage({ keduPalette: window.KeduAppearance.current() }, location.origin);
}
frame.addEventListener("load", () => {
  syncTheme();
  if (requested) showJourney(requested);
});
addEventListener("kedu-appearance", syncTheme);
const btnExpand = $("#expand"),
  stage = $("#stage");
const others = $$(".mast, .hero, .demo > :not(#stage), .download-block, .help, footer, .skip");
function expand(on) {
  stage.classList.toggle("wide", on);
  document.documentElement.classList.toggle("no-scroll", on);
  for (const x of others) x.inert = on;
  btnExpand.setAttribute("aria-pressed", String(on));
  btnExpand.querySelector("span").textContent = on ? "收起体验" : "展开体验";
  btnExpand.focus({ preventScroll: true });
  if (
    !on &&
    (btnExpand.getBoundingClientRect().top < 85 ||
      btnExpand.getBoundingClientRect().bottom > innerHeight)
  )
    stage.scrollIntoView({ block: "start", behavior: "instant" });
}
btnExpand.onclick = () => expand(!stage.classList.contains("wide"));
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  if (stage.classList.contains("wide")) expand(false);
  if ($("#navigation").classList.contains("menu-open")) {
    navOpen(false);
    $("#nav-toggle").focus();
  }
});
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
  if (e.data.keduView && !requested) markJourney(e.data.keduView);
  if (e.data.keduReady) {
    syncTheme();
    if (requested) showJourney(requested);
  }
  if (e.data.keduChoice && e.data.keduChoice !== window.KeduAppearance.current())
    window.KeduAppearance.choose(e.data.keduChoice);
  if (e.data.keduCollapse && stage.classList.contains("wide")) expand(false);
  if (e.data.keduDownload) {
    if (stage.classList.contains("wide")) expand(false);
    location.hash = "download";
    $("#download").scrollIntoView({ block: "start" });
  }
});
const positions = [$("#try"), $("#download"), $("#verify"), $("#help")];
let activeSection = "",
  pending = false;
function highlight() {
  pending = false;
  if (stage.classList.contains("wide")) return;
  const line = $(".mast").getBoundingClientRect().bottom + Math.min(160, innerHeight * 0.24);
  const current =
    positions.filter((item) => item.getBoundingClientRect().top <= line).at(-1)?.id || "";
  if (current === activeSection) return;
  activeSection = current;
  for (const a of $$("#navigation a")) {
    if (current && a.hash === "#" + current) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  }
}
function scheduleHighlight() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(highlight);
  }
}
addEventListener("scroll", scheduleHighlight, { passive: true });
addEventListener("resize", scheduleHighlight);
addEventListener("load", highlight);
const steps = {
  "KEDU.exe": "请在完整解压的 KEDU 文件夹里打开，保留同级目录。",
  "BridgeDesk.exe": "这是窗口组件。请返回 KEDU 文件夹，打开 KEDU.exe。",
  "Build-KEDU.bat": "在源码文件夹内双击此脚本，需要保留其余文件。",
};
let serial = 0;
$("#file").addEventListener("change", async (e) => {
  const n = ++serial,
    f = e.target.files[0],
    status = $("#status");
  status.className = "";
  const next = $("#next-action");
  next.hidden = true;
  next.textContent = "";
  e.target.value = "";
  if (!f) {
    status.textContent = "等待选择文件。";
    return;
  }
  if (!/\.(zip|html|exe|bat)$/i.test(f.name) || f.size > 32 * 1024 * 1024 || !f.size) {
    status.textContent = "请选择 8.9 RC3 的原始 ZIP、KEDU.exe、BridgeDesk.exe 或 Build-KEDU.bat。";
    return;
  }
  try {
    status.textContent = "在本机核对中…";
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer())),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    if (n !== serial) return;
    const files = { ...window.KEDU_SUMS, ...window.KEDU_PARTS };
    const match = Object.keys(files).find((name) => files[name] === hash);
    if (match) {
      next.hidden = false;
      next.textContent =
        steps[match] ||
        (match.endsWith("Source.zip")
          ? "全部解压，进入 kedu-desktop，双击 Build-KEDU.bat。"
          : match.endsWith(".html")
            ? "用 Edge 或 Chrome 打开这个文件，所有对话均为演示。"
            : "右键 ZIP → 全部解压 → 打开 KEDU 文件夹 → 双击 KEDU.exe。");
    }
    status.className = match ? "good" : "warn";
    status.textContent = match
      ? "校验一致 · " + match + "\n" + hash
      : "与 8.9 RC3 发布文件不匹配。先别运行，请核对版本及来源。自行构建的 EXE 可能不同。\n" + hash;
  } catch {
    if (n !== serial) return;
    status.textContent = "此浏览器无法核对。可按 Windows 指南中的 PowerShell 步骤手动核对。";
  }
});
