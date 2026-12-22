// Browser-only smoke test of the separate, single-target authorization page.
// No TCP listener, account data or generated credential is used.
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
async function main() {
  const root = path.resolve(__dirname, "../Codex Bridge/engine/ui");
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--disable-background-networking"],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 935, height: 660 },
      locale: "zh-CN",
      serviceWorkers: "block",
    });
    const errors = [],
      other = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const base = "https://bridge.local.invalid";
    await p.context().route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (
        url.origin !== base ||
        !["/index.html", "/style.css", "/icons.js", "/app.js"].includes(
          url.pathname,
        )
      ) {
        other.push(url.pathname);
        return route.abort();
      }
      return route.fulfill({ path: path.join(root, url.pathname.slice(1)) });
    });
    await p.goto(base + "/index.html#sample");
    await p.locator("#login").waitFor({ state: "visible", timeout: 4000 });
    assert.match(await p.title(), /ChatContinue/);
    assert.equal(await p.locator("#login .brand").innerText(), "ChatContinue");
    assert.equal(await p.locator("#login .brand svg").count(), 1);
    assert.equal(await p.locator("#alias").inputValue(), "sample");
    assert.equal(await p.locator("#secret").getAttribute("type"), "password");
    assert.equal(await p.locator("#secret").inputValue(), "");
    assert.equal(await p.locator("#workspace").isVisible(), false);
    for (const width of [935, 430, 360]) {
      await p.setViewportSize({ width, height: 690 });
      assert(
        await p
          .locator("#login")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
    }
    await p.locator("#secret").fill("not-a-valid-credential");
    await p.locator("#connect").click();
    assert.match(await p.locator("#error").innerText(), /核对/);
    assert.deepEqual(errors, []);
    assert.deepEqual(other, []);
    console.log(
      "PASS ChatContinue Bridge identity, alias, empty credential, local validation and responsive login.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
