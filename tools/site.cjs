// Assemble only the promotional site and its isolated, offline app. No deployment.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  args = process.argv.slice(2);
assert.equal(args.length, 2, "node tools/site.cjs <release-assets> <new-site-directory>");
const release = path.resolve(args[0]),
  out = path.resolve(args[1]);
assert(path.relative(root, out).startsWith(".." + path.sep) && !fs.existsSync(out));
const crypto = require("node:crypto");
// Check reader-facing labels and download targets before generating Pages.
const { version } = require("../package.json");
const label = version.replace(/(?:\.0)?-rc\.(\d+)$/, " RC$1");
const text = (file) => fs.readFileSync(path.join(root, file), "utf8");
for (const file of [
  "docs/windows.md",
  "Codex Bridge/使用说明.md",
  "site/index.html",
  "site/guide.html",
  "README.md",
  "src/board.jsx",
  "src/kedu.css",
]) {
  const labels = text(file).match(/\b\d+\.\d+(?:\.\d+)? RC\d+\b/g) || [];
  assert(
    text(file).includes(label) && labels.every((v) => v === label),
    file + ": expected " + label,
  );
}
for (const file of ["README.md", "docs/windows.md", "site/index.html", "site/guide.js"]) {
  assert(
    text(file).includes("/releases/download/v" + version + "/") &&
      [...text(file).matchAll(/\/releases\/(?:tag|download)\/v([\d.]+(?:-rc\.\d+)?)/g)].every(
        (match) => match[1] === version,
      ),
    file + ": review release links",
  );
}
for (const file of ["Codex Bridge/workbench/index.html", "Codex Bridge/desktop/Shell.cs", "Codex Bridge/Bridge.pyw", "site/guide.js", "site/tour.html", "tools/Portable.cs", "site/index.html", "site/guide.html"]) {
  assert(text(file).includes("ChatContinue") || text(file).includes("Chat<span>Continue"), file + ": check application name");
}
const sums = {};
const expected = [
  "ChatContinue-" + version + "-Bridge.zip",
  "ChatContinue-" + version + "-Source.zip",
  "ChatContinue-" + version + "-Windows-x64.zip",
];
for (const line of fs
  .readFileSync(path.join(release, "SHA256SUMS.txt"), "utf8")
  .trim()
  .split(/\r?\n/)) {
  const [h, file] = line.split("  ");
  assert(expected.includes(file) && !sums[file]);
  assert.equal(
    h,
    crypto
      .createHash("sha256")
      .update(fs.readFileSync(path.join(release, file)))
      .digest("hex"),
  );
  sums[file] = h;
}
assert.deepEqual(Object.keys(sums).sort(), expected.sort());
for (const file of expected)
  assert(text("site/index.html").includes("/releases/download/v" + version + "/" + file));
// Verify the installer inside both desktop and source downloads, plus the
// separately downloadable copy. A mismatch would break the guided installation.
// Compute component hashes from the already checked archives. Never execute
// files from the ZIP or source signing keys from the local computer.
const parts = JSON.parse(
  require("node:child_process").execFileSync(
    "python",
    [
      "-I",
      "-B",
      "-X",
      "utf8",
      "-c",
      [
        "import sys, hashlib, zipfile, json",
        "with zipfile.ZipFile(sys.argv[1]) as win, zipfile.ZipFile(sys.argv[2]) as src, zipfile.ZipFile(sys.argv[3]) as addon:",
        "    assert win.read('ChatContinue/Source.zip') == open(sys.argv[2], 'rb').read()",
        "    norm=lambda d: d.replace(bytes([13,10]), bytes([10]))",
        "    for name in addon.namelist():",
        "        path='LICENSE' if name == 'codex-plugin/LICENSE' else name",
        "        assert norm(win.read('ChatContinue/'+path)) == norm(src.read('kedu-desktop/'+path)) == norm(addon.read(name))",
        "def checks(path, names):",
        "    with zipfile.ZipFile(path) as z:",
        "        out = {}",
        "        for name in names:",
        "            data = z.read(name)",
        "            out[name.split('/')[-1]] = hashlib.sha256(data).hexdigest()",
        "        return out",
        "print(json.dumps({**checks(sys.argv[1], ['ChatContinue/ChatContinue.exe', 'ChatContinue/Codex Bridge/desktop/BridgeDesk.exe']), **checks(sys.argv[2], ['kedu-desktop/Build-ChatContinue.bat'])}))",
      ].join("\n"),
      path.join(release, expected[2]),
      path.join(release, expected[1]),
      path.join(release, expected[0]),
    ],
    { encoding: "utf8", windowsHide: true },
  ),
);
assert.deepEqual(Object.keys(parts).sort(), ["BridgeDesk.exe", "Build-ChatContinue.bat", "ChatContinue.exe"]);
fs.mkdirSync(out);
for (const file of [
  "index.html",
  "scenario.css",
  "scenario.js",
  "landing.css",
  "landing.js",
  "appearance.css",
  "appearance.js",
  "support.css",
  "support.js",
  "verify.css",
  "verify.js",
  "guide.html",
  "guide.css",
  "guide.js",
])
  fs.copyFileSync(path.join(root, "site", file), path.join(out, file));
fs.copyFileSync(path.join(root, "Codex Bridge/workbench/mark.svg"), path.join(out, "mark.svg"));
for (const file of ["resume.png", "first-rule.png", "bridge-guide.png", "bridge-activate.png", "bridge-verified.png", "overview.png", "release-assets.png", "release-check.png", "quit-confirm.png"])
{
  const picture = fs.readFileSync(path.join(root,"docs",file));
  const size = [picture.readUInt32BE(16),picture.readUInt32BE(20)];
  assert(text("site/guide.js").includes(JSON.stringify(file) + ": [" + size.join(", ") + "]"),
    "Check guide image dimensions for " + file);
  fs.writeFileSync(path.join(out,file),picture);
}
for(const [,file] of text("site/guide.js").matchAll(/shot\(\s*"([^"]+)"/g))
  assert(fs.existsSync(path.join(out,file)), "Missing guide image: " + file);
fs.copyFileSync(path.join(root, "LICENSE"), path.join(out, "LICENSE"));
// Compile the web preview from the same source. There is no HTML download.
const web = (name) => fs.readFileSync(path.join(root, "site", name), "utf8");
const node = (file, ...args) => require("node:child_process").execFileSync(
  process.execPath, [path.join(root, file), ...args], { cwd: root, windowsHide: true },
);
node("build.cjs");
node("tools/offline.cjs", path.join(out, "try.html"));
let online = fs.readFileSync(path.join(out, "try.html"), "utf8");
const at = (anchor, replacement) => {
  assert.equal(online.split(anchor).length, 2, "Review demo shell: " + anchor);
  online = online.replace(anchor, () => replacement);
};
const boot = web("appearance.js"),
  adapter = web("web-demo.js");
const style = web("appearance.css") + "\n" + web("web-demo.css");
assert(!/<\/script/i.test(boot + adapter) && !/<\/style/i.test(style));
at(
  "</head>",
  '<meta name="theme-color" content="#111516"><script>' +
    boot +
    "</script><style>" +
    style +
    "</style></head>",
);
at('<div id="root"></div>', '<div id="root"></div><script>' + adapter + "</script>");
at(
  "window.previewOnly=true;",
  "localStorage.keduTheme=document.documentElement.dataset.theme;window.previewOnly=true;",
);
assert(online.includes("connect-src 'none'") && !online.includes("window.chrome.webview"));
fs.writeFileSync(path.join(out, "try.html"), online);
fs.writeFileSync(
  path.join(out, "checksums.js"),
  "window.KEDU_SUMS=" +
    JSON.stringify(sums) +
    ";\n" +
    "window.KEDU_PARTS=" +
    JSON.stringify(parts) +
    ";\n",
);
// A new HTML document must not reuse an older stylesheet or script
// while Pages and browsers are still serving the previous deployment.
for (const name of ["index.html", "guide.html"]) {
  const file = path.join(out, name);
  const doc = fs
    .readFileSync(file, "utf8")
    .replace(/((?:src|href)=")([a-z-]+\.(?:js|css|svg)|try\.html)"/g, (match, prefix, resource) => {
      if (resource === "try.html" && prefix === 'href="') return match;
      const version = crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(out, resource)))
        .digest("hex")
        .slice(0, 12);
      return prefix + resource + "?v=" + version + '"';
    });
  fs.writeFileSync(file, doc);
}
fs.writeFileSync(path.join(out, ".nojekyll"), "");
console.log("Static site built with verified release checksums.");
