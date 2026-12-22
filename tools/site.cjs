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
  "Kedu-8.9.0-rc.2-Source.zip",
  "Kedu-8.9.0-rc.2-Windows-x64.zip",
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
fs.mkdirSync(out);
for (const file of ["index.html", "landing.css", "landing.js"])
  fs.copyFileSync(path.join(root, "site", file), path.join(out, file));
fs.copyFileSync(
  path.join(root, "Codex Bridge/workbench/mark.svg"),
  path.join(out, "mark.svg"),
);
fs.copyFileSync(path.join(root, "LICENSE"), path.join(out, "LICENSE"));
fs.copyFileSync(
  path.join(release, "Kedu-8.9-Interactive.html"),
  path.join(out, "try.html"),
);
fs.writeFileSync(
  path.join(out, "checksums.js"),
  "window.KEDU_SUMS=" + JSON.stringify(sums) + ";\n",
);
fs.writeFileSync(path.join(out, ".nojekyll"), "");
console.log("Static site built with verified release checksums.");
