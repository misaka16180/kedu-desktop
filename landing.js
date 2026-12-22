const $ = (s) => document.querySelector(s);
const range = $("#rate");
const duration = (min) =>
  Math.floor(min / 60)
    ? Math.floor(min / 60) +
      " 小时" +
      (min % 60 ? " " + (min % 60) + " 分钟" : "")
    : min + " 分钟";
function update() {
  const rate = Number(range.value),
    minutes = Math.round((62 * 60) / rate),
    x = Math.min(478, 2 + (476 * 62 * 60) / rate / 134),
    y = 11 + 58 * Math.min(1, (rate * 134) / 60 / 62);
  $("output").textContent = rate.toFixed(1) + "% / 小时";
  $("#result").textContent =
    minutes >= 134 ? "预计可用到重置" : "约 " + duration(minutes) + " 后耗尽";
  $("#tip").setAttribute("cx", x);
  $("#tip").setAttribute("cy", y);
  $("#projection").setAttribute("d", "M2 11L" + x + " " + y);
  $("#area").setAttribute("d", "M2 11L" + x + " " + y + "V70H2Z");
}
range.addEventListener("input", update);
update();
const tips = {
  home: "点击分时柱查看会话，点「实时速率」查看最近生成的记录。",
  chat: "在「把采访剪成一分钟短片」里发送「继续」，再点「查回执」，看看接下来怎么剪。",
  plan: "选一个会话，设置时间和内容，保存后在「任务记录」中试着暂停或撤销。",
  auto: "把额度门槛改为 10%，再点「核对并保存」，看看会影响哪些会话。",
  agents: "选中采访短片，打开「字幕校对」的信箱，或者试着创建一个新的子代理。",
  access:
    "试着把一个会话绑定到自定义别名。这里不会开放端口，也不会创建真实密钥。",
};
const frame = $("iframe");
for (const btn of document.querySelectorAll("#journeys button")) {
  btn.onclick = () => {
    const key = btn.dataset.key;
    for (const s of document.querySelectorAll("#journeys button"))
      s.setAttribute("aria-pressed", String(btn === s));
    $(".hint").textContent = tips[key];
    $(".demo .soft").href = "try.html#" + key;
    if (
      frame.contentWindow &&
      frame.contentDocument?.querySelector("#root .app")
    )
      frame.contentWindow.postMessage(
        { keduPage: key },
        location.origin === "null" ? "*" : location.origin,
      );
    else frame.src = "try.html?start=" + key + "#" + key;
  };
}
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
    status.textContent =
      "请选择 8.9 RC3 的原始 ZIP、演示 HTML、KEDU.exe、BridgeDesk.exe 或 Build-KEDU.bat。";
    return;
  }
  try {
    status.textContent = "在本机核对中…";
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", await f.arrayBuffer()),
      ),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    if (n !== serial) return;
    const files = { ...window.KEDU_SUMS, ...window.KEDU_PARTS };
    const match = Object.keys(files).find((name) => files[name] === hash);
    if (match) {
      next.hidden = false;
      next.textContent = steps[match] || (
        match.endsWith("Source.zip")
          ? "全部解压，进入 kedu-desktop，双击 Build-KEDU.bat。"
          : match.endsWith(".html")
            ? "用 Edge 或 Chrome 打开这个文件，所有对话均为演示。"
            : "右键 ZIP → 全部解压 → 打开 KEDU 文件夹 → 双击 KEDU.exe。"
      );
    }
    status.className = match ? "good" : "warn";
    status.textContent = match
      ? "校验一致 · " + match + "\n" + hash
      : "与 8.9 RC3 发布文件不匹配。先别运行，请核对版本及来源。自行构建的 EXE 可能不同。\n" +
        hash;
  } catch {
    if (n !== serial) return;
    status.textContent =
      "此浏览器无法核对。请使用说明中的 PowerShell 命令与校验清单比对。";
  }
});
