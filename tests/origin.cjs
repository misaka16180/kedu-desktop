const path = require("node:path");
const base = path.resolve(__dirname, "../Codex Bridge/workbench");
const origin = "https://bridge.local.invalid";
const url = origin + "/index.html";
const paths = new Set(["/index.html", "/app.js", "/app.css", "/mark.svg"]);
async function isolate(context) {
  await context.route("**/*", (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (req.method() !== "GET" || u.origin !== origin || !paths.has(u.pathname))
      return route.abort();
    return route.fulfill({ path: path.join(base, u.pathname.slice(1)) });
  });
}
module.exports = { url, isolate };
