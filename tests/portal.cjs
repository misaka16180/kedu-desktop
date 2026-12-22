// Exercise the reviewed Pages tree without a listener, user profile or API calls.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const dir = path.resolve(process.argv[2]);
const base = "https://kedu.invalid/kedu-desktop/";
const mirrors = ["https://pan.quark.cn/s/438b7b6ae429", "https://pan.quark.cn/s/a70eed7bc798"];
const files = ["Windows-x64.zip", "Source.zip"];
const origin =
  "https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.3/Kedu-8.9.0-rc.3-";
const errors = [];
function watch(p) {
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 140));
  });
}
async function setup(browser, width = 1366, color = "dark", store = true) {
  const ctx = await browser.newContext({
    viewport: { width, height: 840 },
    locale: "zh-CN",
    colorScheme: color,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  await ctx.route("**/*", (r) => {
    const addr = new URL(r.request().url());
    const name = addr.pathname.split("/").pop() || "index.html";
    if (
      !addr.href.startsWith(base) ||
      !/^[\w.-]+\.(html|js|css|svg|png)$/.test(name) ||
      !fs.existsSync(path.join(dir, name))
    ) {
      errors.push("Unexpected network request: " + addr.origin);
      return r.abort();
    }
    return r.fulfill({ path: path.join(dir, name) });
  });
  if (!store)
    await ctx.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
  ctx.on("page", watch);
  return ctx;
}
async function themed(where, color) {
  await where.locator('html[data-theme="' + color + '"]').waitFor({ state: "attached" });
}
async function fits(p, label) {
  const report = await p.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("document");
    const controls = [
      ...document.querySelectorAll(
        ".bar, .actions, .kd-question, .choices article, .btn, .choice-actions, .preview, .big, .guide-bar, #tour, #pager, .sources, .intro, .speed",
      ),
    ];
    for (const item of controls) {
      if (item.getBoundingClientRect().width && item.scrollWidth > item.clientWidth + 2)
        bad.push(item.className || item.id);
    }
    return bad;
  });
  assert.deepEqual(report, [], label + " overflows: " + report);
}
async function choose(p, mode) {
  if (!(await p.locator(".kd-question").isVisible())) await p.locator("[data-palette]").click();
  await p.locator('[data-choice="' + mode + '"]').click();
  await p.locator(".kd-question").waitFor({ state: "hidden" });
}
async function desktop(browser) {
  const ctx = await setup(browser);
  try {
    const p = await ctx.newPage();
    await p.goto(base);
    const frame = p.frameLocator("#screen iframe");
    await themed(p, "dark");
    assert(await p.locator("[data-choice=system][aria-pressed=true]").isVisible());
    assert.equal(await p.locator('a[href*="Interactive.html"]').count(), 0);
    assert.equal(await p.locator(".actions .primary").getAttribute("href"), "try.html");
    assert.equal(await p.locator(".actions .outline").getAttribute("href"), "#download");
    assert.equal(await p.locator("#download article").count(), 2);
    for (const [i, reference] of mirrors.entries()) {
      const card = p.locator("#download article").nth(i);
      assert.equal(await card.locator("a.primary").getAttribute("href"), origin + files[i]);
      assert.equal(await card.locator('a[rel~="sponsored"]').getAttribute("href"), reference);
    }
    assert.match(await p.locator("#disclosure").innerText(), /可能获得推广收益/);
    assert.match(await p.locator("#balance").innerText(), /31%/);
    await p.locator("#rate").press("End");
    assert.match(await p.locator("#result").innerText(), /57 分钟/);
    await p.locator("#rate").press("Home");
    assert.match(await p.locator("#balance").innerText(), /60%/);
    await p.emulateMedia({ colorScheme: "light" });
    await themed(p, "light");
    await choose(p, "dark");
    await p.reload();
    await themed(p, "dark");
    assert(!(await p.locator(".kd-question").isVisible()));
    await p.locator('#navigation a[href="#try"]').click();
    await frame.locator("#root .app").waitFor();
    await themed(frame, "dark");
    assert(!(await frame.locator(".kd-question").isVisible()));
    console.log("PASS downloads, forecast, system appearance and reload");
    for (const tab of ["home", "auto", "agents", "access", "plan", "home", "chat"]) {
      await p.locator('[data-key="' + tab + '"]').click();
      await frame.locator("#to-" + tab + '[aria-current="page"]').waitFor({ state: "attached" });
    }
    const draft = frame.locator(".composeBox textarea");
    await draft.fill("未发送的演示草稿");
    await choose(p, "light");
    await themed(frame, "light");
    await frame.locator('.railEnd [aria-label="深色模式"]').waitFor({ state: "attached" });
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await p.locator("#expand").click();
    assert(await p.locator("#stage.wide").isVisible());
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await draft.press("Escape");
    await p.locator("#stage.wide").waitFor({ state: "hidden" });
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await frame.locator('.railEnd [aria-label="深色模式"]').click();
    await themed(p, "dark");
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await p.locator("#restart").click();
    await frame.locator('#to-home[aria-current="page"]').waitFor({ state: "attached" });
    console.log("PASS six demo entries, non-destructive expansion, two-way appearance and reset");
    const q = await ctx.newPage();
    await q.goto(base + "try.html#chat");
    await themed(q, "dark");
    await q.locator(".composeBox textarea").fill("仅测试外观");
    await choose(q, "light");
    await themed(p, "light");
    await themed(frame, "light");
    assert.equal(await q.locator(".composeBox textarea").inputValue(), "仅测试外观");
    assert.equal(await q.locator("#tour .download").getAttribute("href"), "./#download");
    await choose(q, "system");
    await q.emulateMedia({ colorScheme: "light" });
    await themed(q, "light");
    await q.emulateMedia({ colorScheme: "dark" });
    await themed(q, "dark");
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), ["kedu.site.appearance.v1"]);
    await q.goto(base + "guide.html#build-1");
    assert(!(await q.locator(".kd-question").isVisible()));
    await choose(q, "light");
    await themed(q, "light");
    for (const [i, kind] of ["win", "build"].entries()) {
      await q.locator("#" + kind).click();
      await q.locator("#steps a[aria-current=step][href='#" + kind + "-1']").waitFor();
      assert.equal(await q.locator(".sources .mirror").getAttribute("href"), mirrors[i]);
      assert.equal(await q.locator(".sources a:first-child").getAttribute("href"), origin + files[i]);
      assert.match(await q.locator("#funding").innerText(), /可能获得推广收益/);
      for (let step = 1; step <= 5; step++) {
        if (step > 1) await q.locator("#next").click();
        await q.locator("#steps a[aria-current=step][href='#" + kind + "-" + step + "']").waitFor();
        await fits(q, "guide " + kind + step);
        if (await q.locator(".zoom").count()) {
          await q.locator(".zoom").first().click();
          await q.locator("dialog[open]").waitFor();
          await q.keyboard.press("Escape");
          await q.locator("dialog[open]").waitFor({ state: "hidden" });
        }
      }
    }
    console.log("PASS standalone app, private theme state and guide step 1–5 on both paths");
  } finally {
    await ctx.close();
  }
}
async function screens(browser) {
  const ctx = await setup(browser, 390, "light");
  try {
    const p = await ctx.newPage();
    for (const dest of ["", "guide.html#win-1", "try.html#chat"]) {
      await p.goto(base + dest);
      if (dest.startsWith("try")) await p.locator(".composeBox").waitFor({ state: "attached" });
      for (const w of [
        320, 360, 390, 430, 620, 730, 731, 768, 810, 860, 861, 940, 941, 1024, 1140, 1141, 1200, 1366,
        1440, 1920,
      ]) {
        await p.setViewportSize({ width: w, height: 840 });
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        await fits(p, w + " " + dest);
      }
    }
    await p.setViewportSize({ width: 390, height: 840 });
    await p.goto(base);
    await p.locator("#nav-toggle").click();
    await p.locator('#navigation a[href="#download"]').click();
    assert(!(await p.locator("#navigation").isVisible()));
    await p.locator("[data-palette]").click();
    await p.locator(".chooser-popup [data-choice=dark]").click();
    await themed(p, "dark");
    await p.goto(base + "guide.html#build-1");
    await themed(p, "dark");
    await p.locator(".sources .mirror").waitFor();
    await fits(p, "mobile guide");
    console.log("PASS home, guide and online demo at 20 viewport widths, mobile navigation");
  } finally {
    await ctx.close();
  }
}
async function privateMode(browser) {
  const ctx = await setup(browser, 1100, "dark", false);
  try {
    const p = await ctx.newPage();
    await p.goto(base);
    await choose(p, "light");
    await themed(p, "light");
    await p.locator("#screen").scrollIntoViewIfNeeded();
    const frame = p.frameLocator("iframe");
    await frame.locator("#root .app").waitFor();
    await themed(frame, "light");
    await p.goto(base + "try.html");
    await p.locator("#root .app").waitFor();
    await choose(p, "light");
    await themed(p, "light");
    console.log("PASS blocked localStorage, no user data or host access required");
  } finally {
    await ctx.close();
  }
}
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const results = await Promise.allSettled([
      desktop(browser),
      screens(browser),
      privateMode(browser),
    ]);
    const failed = results.filter((n) => n.status === "rejected");
    for (const r of failed) console.error(r.reason);
    assert.deepEqual(errors, []);
    assert.equal(failed.length, 0);
    console.log("PASS no external requests, JavaScript errors, or browser errors");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
