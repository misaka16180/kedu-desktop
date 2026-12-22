const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const out = path.resolve(process.argv[2] || "../ChatContinue-8.9-Interactive.html");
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
const licenses = (
  get("LICENSE") +
  "\n\nThird-party notices:\n" +
  get("Codex Bridge/workbench/LICENSES.txt")
).replaceAll("-->", "--&gt;");
const shell =
  '<!doctype html><html lang="zh-CN" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; media-src data:; connect-src \'none\'; object-src \'none\'; frame-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>ChatContinue · 互动演示</title><link rel="icon" href="' +
  mark +
  '"><style>' +
  css;
const frame =
  get("site/tour.css") + "</style></head><body>" + get("site/tour.html");
const logic =
  "(async function(){\n" +
  "const epoch=globalThis.Date.now(),snapshot=+new globalThis.Date(2026,11,21,19,48,15);const Date=class extends globalThis.Date{constructor(...args){super(...(args.length?args:[Date.now()]))} static now(){return snapshot+globalThis.Date.now()-epoch}};\n" +
  "const localStorage=Object.assign(Object.create(null),{getItem(k){return this[k]??null},setItem(k,v){this[k]=String(v)},removeItem(k){delete this[k]}});window.previewOnly=true;\n" +
  get("site/simulator.js") +
  "\n" +
  get("site/tour.js") +
  "\n" +
  runtime +
  '\n})().catch(()=>{document.querySelector("#demo-info").hidden=false;document.querySelector("#demo-info").textContent="请在较新的桌面版 Edge 或 Chrome 中打开离线演示。"})';
assert(!logic.toLowerCase().includes("</script"));
new (require("node:vm").Script)(logic);
fs.writeFileSync(
  out,
  shell +
    frame +
    "<script>" +
    logic +
    "</script>\n<!-- ChatContinue · Offline demonstration · Fixtures only.\n" +
    licenses +
    "--></body></html>",
  { flag: "wx" },
);
console.log("local preview", fs.statSync(out).size);
