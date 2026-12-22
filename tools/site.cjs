// Assemble only the promotional site and its isolated, offline app. No deployment.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  args = process.argv.slice(2);
assert.equal(
  args.length,
  2,
  "node tools/site.cjs <release-assets> <new-site-directory>",
);
const release = path.resolve(args[0]),
  out = path.resolve(args[1]);
assert(
  path.relative(root, out).startsWith(".." + path.sep) && !fs.existsSync(out),
);
const crypto = require("node:crypto");
const sums = {};
const expected = [
  "Kedu-8.9-Interactive.html",
  "Kedu-8.9.0-rc.3-Source.zip",
  "Kedu-8.9.0-rc.3-Windows-x64.zip",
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
// Compute component hashes from the already checked archives. Never execute
// files from the ZIP or source signing keys from the local computer.
const parts = JSON.parse(require("node:child_process").execFileSync("python", [
  "-I", "-B", "-X", "utf8", "-c", [
    "import sys, hashlib, zipfile, json",
    "def checks(path, names):",
    "    with zipfile.ZipFile(path) as z:",
    "        out = {}",
    "        for name in names:",
    "            data = z.read(name)",
    "            out[name.split('/')[-1]] = hashlib.sha256(data).hexdigest()",
    "        return out",
    "print(json.dumps({**checks(sys.argv[1], ['KEDU/KEDU.exe', 'KEDU/Codex Bridge/desktop/BridgeDesk.exe']), **checks(sys.argv[2], ['kedu-desktop/Build-KEDU.bat'])}))",
  ].join("\n"),
  path.join(release, expected[2]), path.join(release, expected[1]),
], {encoding:"utf8", windowsHide:true}));
assert.deepEqual(Object.keys(parts).sort(), ["BridgeDesk.exe", "Build-KEDU.bat", "KEDU.exe"]);
fs.mkdirSync(out);
for (const file of ["index.html", "landing.css", "landing.js", "guide.html", "guide.css", "guide.js"])
  fs.copyFileSync(path.join(root, "site", file), path.join(out, file));
fs.copyFileSync(
  path.join(root, "Codex Bridge/workbench/mark.svg"),
  path.join(out, "mark.svg"),
);
for (const file of ["overview.png", "release-assets.png", "release-check.png", "quit-confirm.png"])
  fs.copyFileSync(path.join(root, "docs", file), path.join(out, file));
fs.copyFileSync(path.join(root, "LICENSE"), path.join(out, "LICENSE"));
fs.copyFileSync(
  path.join(release, "Kedu-8.9-Interactive.html"),
  path.join(out, "try.html"),
);
fs.writeFileSync(
  path.join(out, "checksums.js"),
  "window.KEDU_SUMS=" + JSON.stringify(sums) + ";\n" +
  "window.KEDU_PARTS=" + JSON.stringify(parts) + ";\n",
);
fs.writeFileSync(path.join(out, ".nojekyll"), "");
console.log("Static site built with verified release checksums.");
