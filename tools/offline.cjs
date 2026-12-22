const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const out = path.resolve(process.argv[2] || "../Kedu-8.9-Interactive.html");
assert(
  out.toLowerCase().endsWith(".html") &&
    path.relative(root, out).startsWith(".." + path.sep),
  "Choose an HTML file outside the checkout",
);
const get = (n) => fs.readFileSync(path.join(root, n), "utf8");
const mark =
  "data:image/svg+xml;base64," +
  Buffer.from(get("Codex Bridge/workbench/mark.svg")).toString("base64");
const css = get("Codex Bridge/workbench/app.css");
const app = get("Codex Bridge/workbench/app.js");
assert(app.includes("window.chrome.webview") && app.includes("mark.svg"));
const runtime = app
  .replaceAll("window.chrome.webview", "demoHost")
  .replaceAll("navigator.clipboard.writeText", "demoCopy")
  .replaceAll("mark.svg", mark);
assert(!/window\.chrome|navigator\.clipboard|<\/script/i.test(runtime));
const sim = get("tests/mock.js")
  .replace("window.chrome ??= {};", "")
  .replace("window.chrome.webview = {", "demoHost = {")
  .replace(
    'if (typeof msg !== "object") return;',
    'if (typeof msg !== "object") { if(["hide","pin","unpin","exit"].includes(msg)) infoBox("托盘与窗口控制仅在桌面版中可用"); return; }',
  )
  .replace(
    'throw Error("Unexpected op " + op);',
    'throw Error("此操作需要完整桌面版，演示不会连接任何外部服务。");',
  )
  .replace(
    'if (msg.ns==="source") calls.push({id,op,ns:"source"}); else calls.push(msg);',
    'if(calls.length>80)calls.shift();calls.push({id,op});if(["send","dmSend","configure","change","save","adopt","childRequest"].includes(op)) infoBox("操作已在本页模拟，未提交给 Codex");',
  );
assert(sim.includes("demoHost = {") && !sim.includes("window.chrome"));
const seed = get("tests/sample83.cjs").replace(
  "module.exports =",
  "const populate =",
);
const licenses = (
  get("LICENSE") +
  "\n\nThird-party notices:\n" +
  get("Codex Bridge/workbench/LICENSES.txt")
).replaceAll("-->", "--&gt;");
const shell =
  '<!doctype html><html lang="zh-CN" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; media-src data:; connect-src \'none\'; object-src \'none\'; frame-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>刻度 KEDU · Codex 会话与用量工作台 · 本地演示</title><link rel="icon" href="' +
  mark +
  '"><style>' +
  css;
const frame =
  "@media(prefers-reduced-motion:no-preference){#tour button{transition:background 130ms}}" +
  "body{--demo-height:44px} #root{height:calc(100% - var(--demo-height))!important} #tour{display:flex;align-items:center;height:var(--demo-height);padding:0 18px;border-bottom:1px solid var(--line);background:var(--paper);gap:10px;font-size:12px;color:var(--muted)}#tour b{color:var(--ink);font-size:13px;font-weight:600}#tour i{font-style:normal;font-weight:600;color:var(--blue);padding:2px 7px;border:1px solid var(--line);border-radius:6px}#tour .grow{flex:1}#tour button{display:inline-flex;font-size:12.5px;align-items:center;justify-content:center;border-radius:6px;color:var(--ink);padding:4px 10px;white-space:nowrap;background:transparent;border:0}#tour button:hover,#tour button[aria-pressed=true]{background:var(--active);color:var(--blue)}#tour span{white-space:nowrap}#demo-info{pointer-events:none;position:fixed;bottom:65px;left:50%;transform:translateX(-50%);font-size:13px;padding:10px 17px;border-radius:10px;background:var(--ink);color:var(--paper);box-shadow:0 4px 15px #0003;z-index:99999}#demo-info[hidden]{display:none} @media(max-width:960px){#tour .description{display:none}} @media(max-width:670px){#tour b{display:none}#tour{gap:4px;padding:0 8px}#tour button{font-size:12px;padding:4px 6px}} @media(max-width:400px){#tour .reset{display:none}}" +
  '</style></head><body><section id="tour" aria-label="离线预览"><i>离线演示</i><b>Codex 会话与用量工作台</b><span class="description">虚构数据 · 不发消息，不连接账号</span><span class="grow"></span><button data-page="home">看用量</button><button data-page="chat">接续会话</button><button data-page="auto">设续跑规则</button><button class="reset">重置演示</button></section><div id="root"></div><div id="demo-info" role="status" hidden></div><noscript>请用桌面浏览器打开这个离线演示。</noscript>';
const logic =
  "(async function(){\n" +
  "const epoch=globalThis.Date.now(),snapshot=+new globalThis.Date(2026,11,21,19,48,15);const Date=class extends globalThis.Date{constructor(...args){super(...(args.length?args:[Date.now()]))} static now(){return snapshot+globalThis.Date.now()-epoch}};\n" +
  'let demoHost,notifier;const localStorage=Object.assign(Object.create(null),{getItem(k){return this[k]??null},setItem(k,v){this[k]=String(v)},removeItem(k){delete this[k]}});window.previewOnly=true;\n' +
  'function infoBox(text){const box=document.getElementById("demo-info");box.textContent=text;box.hidden=false;clearTimeout(notifier);notifier=setTimeout(()=>box.hidden=true,2600)}const demoCopy=async()=>{throw Error("离线演示未启用剪贴板")};\n' +
  'addEventListener("click",e=>{if(e.target.closest?.("a,input[type=file]")){e.preventDefault();e.stopImmediatePropagation();infoBox("演示不访问外部链接或本地附件")}},true);addEventListener("drop",e=>{e.preventDefault();e.stopImmediatePropagation()},true);\n' +
  sim +
  "\n" +
  seed +
  "\n" +
  'await populate({evaluate:f=>f(),clock:{fastForward:async()=>{}}},async()=>{});Object.assign(state.jobs[0],{note:"等待展览排期确认",state:"paused",mode:"message",text:"请核对展览时间与预约码。"});state.jobs[0].target.state="已暂停";\n' +
  'document.querySelector("#tour .reset").onclick=()=>location.reload();const nav=document.querySelectorAll("#tour [data-page]");for(const b of nav){b.onclick=()=>{const dest=b.dataset.page;document.getElementById("to-"+dest)?.click();if(dest==="chat"){let n=0;const waitForList=()=>{if(document.querySelector(".room .composeBox"))return;let row=document.querySelector(".master .entry");if(row){row.click();return}if(++n<50)setTimeout(waitForList,40)};setTimeout(waitForList,70)}}} const observe=()=>{for(const b of nav)b.setAttribute("aria-pressed",String(!!document.querySelector("#to-"+b.dataset.page+"[aria-current=page]")))};new MutationObserver(observe).observe(document.getElementById("root"),{subtree:true,childList:true,attributes:true,attributeFilter:["aria-current"]});\n' +
  runtime +
  '\n})().catch(()=>{document.querySelector("#demo-info").hidden=false;document.querySelector("#demo-info").textContent="请在较新的桌面版 Edge 或 Chrome 中打开离线演示。"})';
assert(!logic.toLowerCase().includes("</script"));
fs.writeFileSync(
  out,
  shell +
    frame +
    "<script>" +
    logic +
    "</script>\n<!-- KEDU · Offline demonstration · Fixtures only.\n" +
    licenses +
    "--></body></html>",
  { flag: "wx" },
);
console.log("local preview", fs.statSync(out).size);
