// A disposable, in-memory UI. No web server, Codex client or account required.
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { url, isolate } = require("../tests/origin.cjs");
const seed = require("../tests/sample83.cjs");
const capture = process.argv.includes("--capture");
const root = path.resolve(__dirname, "..");
const assert = require("node:assert/strict");

async function demo() {
  if (!fs.existsSync(path.join(root, "Codex Bridge/workbench/app.js")))
    throw Error("请先运行 npm run build:web");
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
    await isolate(context);
    // The browser is never given access to a native Codex host. Disallow links,
    // file attachments and popups even while exploring the simulated settings.
    const p = await context.newPage();
    context.on("page", (other) => {
      if (other !== p) other.close().catch(() => {});
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.install({ time: new Date(2026, 11, 21, 19, 48, 15) });
    await p.addInitScript({
      content:
        "window.previewOnly=true;" +
        fs.readFileSync(path.join(root, "tests/mock.js"), "utf8"),
    });
    await p.addInitScript(() => {
      window.open = () => null;
      addEventListener(
        "click",
        (e) => {
          if (e.target.closest?.("a,input[type=file]")) {
            e.preventDefault();
            e.stopImmediatePropagation();
          }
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
    });
    await p.goto(url);
    await p.waitForSelector(".nextRow");
    await p.evaluate(() => {
      document.title = "刻度 KEDU · 本地演示";
      state.jobs[0].note = "等待展览排期确认";
      state.jobs[0].state = "paused";
      state.jobs[0].mode = "message";
      state.jobs[0].text = "请核对展览时间与预约码。";
      state.jobs[0].target.state = "已暂停";
    });
    await p.addStyleTag({
      content:
        "header h1::after{content:'本地演示 · 虚构数据';margin-left:14px;font-size:12px;letter-spacing:.3px;font-weight:500;vertical-align:middle;color:var(--blue);border:1px solid var(--line);padding:3px 8px;border-radius:6px;}" +
        "@media(max-width:780px){header h1::after{content:'演示';margin-left:6px;padding:2px 4px;}}",
    });
    const wait = (n) => p.waitForTimeout(n);
    await seed(p, wait);
    await p.locator(".statTabs b").first().waitFor();
    assert(
      await p.evaluate(
        () => !!window.previewOnly && window.testLedger.events.length > 500,
      ),
    );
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
      await save("overview");
      await p.locator("#to-chat").click();
      await p.locator(".master .entry").first().click();
      await p
        .getByText(/印刷版已预留/)
        .first()
        .waitFor();
      await save("conversations");
      await p.locator("#to-auto").click();
      await p.locator(".detailScroll textarea").first().waitFor();
      await save("rules");
      assert.deepEqual(errors, []);
      assert.equal(
        await p.evaluate(
          () =>
            calls.filter((x) =>
              [
                "send",
                "change",
                "adopt",
                "save",
                "configure",
                "radar",
                "ccfeed",
                "open",
                "openUsage",
              ].includes(x.op),
            ).length,
        ),
        0,
      );
      console.log(
        "PASS demo overview, conversation and rule previews with synthetic data.",
      );
    } else {
      console.log("本地演示仅使用虚构数据。关闭演示窗口即可退出。");
      await p.waitForEvent("close", { timeout: 0 });
    }
  } finally {
    await browser.close();
  }
}
demo().catch((e) => {
  console.error(e.message.slice(-800));
  process.exitCode = 1;
});
