const pages = {
  activity: "续跑中心",
  auto: "自动续跑",
  jobs: "任务记录",
  plan: "新建排班",
  chat: "会话",
  agents: "子代理",
  access: "外部接入",
  usage: "额度预测",
  home: "用量总览",
  realtime: "实时用量",
  sessions: "会话用量",
  requests: "请求日志",
  hours: "时段分析",
  models: "模型与渠道",
  settings: "设置",
};
const nav = document.querySelectorAll("#tour [data-page]");
const menu = document.querySelector("#tour select");
for (const [key, label] of Object.entries(pages))
  menu.add(new Option(label, key));
let navTicket = 0;
function goDemo(dest, target) {
  const serial = ++navTicket;
  if (!Object.hasOwn(pages, dest)) return;
  document.getElementById("to-" + dest)?.click();
  if (dest === "chat" || dest === "agents") {
    let retries = 0;
    const choose = () => {
      if (serial !== navTicket || document.querySelector(".composeBox"))
        return;
      const rows = [...document.querySelectorAll(".master .entry")];
      const row = target
        ? rows.find((e) => e.textContent.includes(target.slice(-8)))
        : rows[0];
      if (row) {
        row.click();
        return;
      }
      if (++retries < 28) setTimeout(choose, 45);
    };
    setTimeout(choose, 80);
  }
}
for (const b of nav) b.onclick = () => goDemo(b.dataset.page);
menu.onchange = () => goDemo(menu.value);
document.querySelector("#tour .reset").onclick = () => location.reload();
let previous = "";
function markActive() {
  const active = document
    .querySelector("nav [aria-current=page]")
    ?.id?.slice(3);
  if (!active || active === previous) return;
  previous = menu.value = active;
  for (const b of nav)
    b.setAttribute("aria-pressed", String(active === b.dataset.page));
}
new MutationObserver(markActive).observe(document.getElementById("root"), {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["aria-current"],
});
const hash = location.hash.slice(1);
if (Object.hasOwn(pages, hash) && hash !== "activity") {
  let attempts = 0;
  const enter = () => {
    if (
      document.querySelector("#to-home") &&
      document.querySelector("header h1")
    ) {
      goDemo(hash);
      return;
    }
    if (++attempts < 60) setTimeout(enter, 50);
  };
  setTimeout(enter, 200);
}
let notifier;
function infoBox(text) {
  const box = document.getElementById("demo-info");
  box.textContent = text;
  box.hidden = false;
  clearTimeout(notifier);
  notifier = setTimeout(() => (box.hidden = true), 3200);
}
const demoCopy = async () => {
  throw Error("演示不会使用剪贴板");
};
addEventListener(
  "click",
  (e) => {
    const el = e.target.closest?.("a,input[type=file]");
    if (!el || el.matches("#tour a")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (el.matches("input[type=file]") && el.closest(".composeBox")) {
      const data = new DataTransfer();
      const canvas = document.createElement("canvas"),
        g = canvas.getContext("2d");
      canvas.width = 360;
      canvas.height = 160;
      g.fillStyle = "#142c26";
      g.fillRect(0, 0, 360, 160);
      g.fillStyle = "#b9ef77";
      g.font = "bold 29px sans-serif";
      g.fillText("等雨停", 28, 72);
      g.font = "15px sans-serif";
      g.fillText("一分钟人物短片   /   片尾样张", 28, 114);
      canvas.toBlob((blob) => {
        data.items.add(new File([blob], "片尾样张.png", { type: "image/png" }));
        el.files = data.files;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
      infoBox("已添加示例图片，未读取本机文件");
    } else infoBox("演示不访问本机文件或外部服务");
  },
  true,
);
addEventListener(
  "drop",
  (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);
addEventListener(
  "paste",
  (e) => {
    if (e.clipboardData?.files?.length) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);

// Only accept named destinations from the same-origin marketing page.
addEventListener("message", (e) => {
  if (
    e.source === window.parent &&
    e.origin === location.origin &&
    Object.hasOwn(pages, e.data?.keduPage)
  )
    goDemo(e.data.keduPage);
});
