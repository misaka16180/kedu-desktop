// A disposable, in-memory UI. No web server, Codex client or account required.
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const { execFileSync } = require("node:child_process");
const os = require("node:os");
const capture = process.argv.includes("--capture");
const root = path.resolve(__dirname, "..");
const assert = require("node:assert/strict");

async function demo() {
  if (!fs.existsSync(path.join(root, "Codex Bridge/workbench/app.js")))
    throw Error("请先运行 npm run build:web");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kedu-demo-"));
  const html = path.join(temp, "try.html");
  execFileSync(process.execPath, [path.join(__dirname, "offline.cjs"), html]);
  const browser = await chromium.launch({
    channel: "msedge",
    headless: capture,
    args: ["--disable-background-networking", "--no-first-run"],
  });
  try {
    const context = await browser.newContext({
      locale: "zh-CN",
      viewport: { width: 1336, height: 886 },
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    const attempts = [];
    await context.route(/^https?:/, (route) => {
      attempts.push(route.request().resourceType());
      return route.abort();
    });
    const p = await context.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(pathToFileURL(html).href);
    const wait = (n) => p.waitForTimeout(n);
    await p.locator(".dashboard .next").first().waitFor({ timeout: 12000 });
    await wait(350);
    if (capture) {
      const folder = path.join(root, "docs");
      fs.mkdirSync(folder, { recursive: true });
      async function save(name) {
        await p.mouse.move(1, 1);
        await wait(430);
        assert.equal(await p.locator("header h1").count(), 1);
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          ),
          false,
        );
        await p.screenshot({
          path: path.join(folder, name + ".png"),
          animations: "disabled",
        });
      }
      await save("resume");
      await p.locator("#to-home").click();
      await p.locator(".statTabs b").first().waitFor();
      await save("overview");
      await p.locator("#to-chat").click();
      await p.locator(".master .entry").first().click();
      await p
        .getByText(/留 6 秒/)
        .first()
        .waitFor();
      await save("conversations");
      await p.locator("#to-auto").click();
      await p.locator(".detailScroll textarea").first().waitFor();
      await save("rules");
      await p.goto(pathToFileURL(html).href + "?intro#setup");
      await p.locator(".keduGuide").waitFor();
      await p.locator(".master .entry").first().click();
      await p.getByRole("button", {name:"生成单会话草稿"}).waitFor();
      await save("first-rule");
      await p.goto(pathToFileURL(html).href + "?bridge#activity");
      await p.getByRole("button", {name:"配置 Bridge 插件"}).click();
      await p.locator(".bridgeGuide details[open]").waitFor();
      await save("bridge-guide");
      const button = name => p.getByRole("button", { name, exact: true });
      await button("自动准备插件").click();
      await button("确认准备").click();
      await button("手动安装并启用").waitFor();
      await save("bridge-activate");
      await button("手动安装并启用").click();
      await button("确认安装并启用").click();
      await p.locator(".bridgeGuide").getByText("自检通过", { exact: true }).waitFor();
      await save("bridge-verified");
      assert.deepEqual(errors, []);
      assert.deepEqual(attempts, []);
      console.log(
        "PASS demo overview, conversation and rule previews with synthetic data.",
      );
    } else {
      console.log("本地演示仅使用虚构数据。关闭演示窗口即可退出。");
      await p.waitForEvent("close", { timeout: 0 });
    }
  } finally {
    await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
demo().catch((e) => {
  console.error(e.message.slice(-800));
  process.exitCode = 1;
});
