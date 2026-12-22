// Exercise the actual downloadable file, without a server, WebView or credentials.
const { chromium } = require("playwright"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { pathToFileURL } = require("node:url"),
  { execFileSync } = require("node:child_process"),
  assert = require("node:assert/strict");
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kedu-public-"));
  const html = path.join(temp, "try.html");
  execFileSync(process.execPath, [
    path.resolve(__dirname, "../tools/offline.cjs"),
    html,
  ]);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const errors = [],
      requests = [];
    const p = await browser.newPage({
      locale: "zh-CN",
      viewport: { width: 1376, height: 904 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(7200);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 180));
    });
    await p.route(/^https?:/, (route) => {
      requests.push(route.request().resourceType());
      return route.abort();
    });
    await p.addInitScript(() => {
      window.nativeCalls = 0;
      window.chrome ??= {};
      Object.defineProperty(window.chrome, "webview", {
        value: { postMessage: () => window.nativeCalls++ },
        writable: false,
      });
      localStorage.setItem("keduTheme", "light");
    });
    const goto = async (page) => {
      await p.goto(pathToFileURL(html).href + "?entry=" + page + "#" + page);
      await p
        .locator("#to-" + page + "[aria-current=page]")
        .waitFor({ state: "attached" });
    };
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first();
    const click = async (name) => button(name).click();
    const text = async (t) =>
      p.getByText(t, { exact: false }).first().waitFor();
    await goto("home");
    await p.locator(".statTabs b").filter({ hasText: "¥" }).first().waitFor();
    assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
    assert.equal(await p.locator("#tour a").count(), 2);
    assert.match(
      await p.locator("#tour a.repo").getAttribute("href"),
      /^https:\/\/github\.com\/misaka16180\/kedu-desktop$/,
    );
    assert.match(await p.locator(".statTabs").innerText(), /¥/);
    console.log("PASS independent example, pricing and project links");
    await p.locator("#tour [data-page=chat]").click();
    await text("留 6 秒");
    assert.equal(await p.locator(".master .entry").count(), 12);
    await p.locator(".composeBox textarea").fill("继续");
    await click("发送");
    await click("查回执");
    await text("按这个节奏");
    await click("附件");
    await text("片尾样张.png");
    await p.locator(".master .entry").nth(1).click();
    await text("竖屏下最下面两项");
    await p.locator(".master .entry").first().click();
    await text("按这个节奏");
    assert.equal(await p.evaluate(() => window.nativeCalls), 0);
    console.log(
      "PASS 12 sessions, send, receipt, sample image and retained history",
    );
    await goto("agents");
    await click("发消息");
    await p.getByPlaceholder("给直属子代理留言").fill("进度");
    await click("投递到信箱");
    await text("待领取");
    await p
      .getByRole("button", { name: /提醒主会话取信/ })
      .first()
      .click();
    await text("演示回执");
    await click("关闭");
    await click("创建子代理");
    await p.locator("textarea:visible").last().fill("核对片尾字幕");
    await click("预览请求");
    await click("确认请求创建");
    await text("上次请求 · 已创建");
    await text("核对片尾字幕");
    console.log("PASS direct mailbox, simulated child and handoff");
    await goto("plan");
    await p.locator(".master .entry").nth(2).click();
    const msg = p.getByPlaceholder("输入需要补发的消息");
    await p
      .locator("select")
      .filter({ has: p.locator('option[value="custom"]') })
      .first()
      .selectOption("custom");
    await p.locator('input[type="datetime-local"]').fill("2026-12-22T09:30");
    await msg.fill("再确认周末骑行路线");
    await p.getByRole("button", { name: /核对排班/ }).click();
    await click("保存排班");
    await p.locator("#to-jobs[aria-current=page]").waitFor();
    await p
      .locator(".master .entry")
      .filter({ hasText: "周末骑行路线" })
      .first()
      .click();
    await text("再确认周末骑行路线");
    await click("暂停");
    await button("恢复").waitFor();
    console.log("PASS saved and paused schedule");
    await goto("auto");
    await p.getByLabel("唤醒消息").first().fill("继续核对字幕");
    await click("核对并保存");
    await click("确认保存");
    await p.locator("#to-jobs").click();
    await p.locator("#to-auto").click();
    await p.locator('textarea[aria-label="唤醒消息"]').first().waitFor();
    assert.equal(
      await p.getByLabel("唤醒消息").first().inputValue(),
      "继续核对字幕",
    );
    console.log("PASS confirmed rule changes");
    await goto("access");
    await click("开启接入");
    await click("确认");
    await button("停止接入").waitFor();
    assert.equal(await p.evaluate(() => window.nativeCalls), 0);
    await p.locator("#tour button.reset").click();
    await button("开启接入").waitFor();
    assert.equal(
      await p.evaluate(() => localStorage.getItem("keduTheme")),
      "light",
    );
    const keys = await p
      .locator("#tour option")
      .evaluateAll((nodes) => nodes.map((n) => n.value));
    assert.equal(keys.length, 15);
    for (const width of [1280, 390, 320]) {
      await p.setViewportSize({ width, height: 828 });
      for (const name of keys) {
        if (width > 900) await p.locator("#to-" + name).click();
        else await p.locator("#tour select").selectOption(name);
        await p
          .locator("#to-" + name + "[aria-current=page]")
          .waitFor({ state: "attached" });
        await p.waitForTimeout(105);
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          true,
          name,
        );
      }
    }
    assert.equal(await p.evaluate(() => window.nativeCalls), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log(
      "PASS 45 viewports, binding toggle, reset, zero native calls and network requests",
    );
  } finally {
    await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 620));
  process.exitCode = 1;
});
