const run = require("./harness.cjs");
async function check({ p, assert, wait, go, shot }) {
  const $ = (s) => p.locator(s).first(),
    btn = (name) => p.getByRole("button", { name, exact: true }).first();
  const cost = () => $(".valuationSummary b").innerText();
  const count = (op) =>
    p.evaluate(
      (k) => calls.filter((c) => c.ns === "source" && c.op === k).length,
      op,
    );
  await p.evaluate(({ q, ledger }) => {
    Object.assign(state.quota, q);
    window.testLedger = ledger;
    window.pushLedger = true;
  }, require("./window86.cjs")(1797918254));
  await p.clock.fastForward(16000);
  await wait(450);
  await btn("近 24 小时").click();
  assert.equal(await count("status"), 1);
  assert.equal(await count("connect"), 0);
  await btn("连接 ModelDial").click();
  await btn("连接并每天更新").waitFor();
  await shot("feed-home");
  await p.keyboard.press("Escape");
  await go("models");
  await p.waitForSelector(".planOptions");
  const initial = await cost();
  assert.match(initial, /[0-9]/);
  await btn("连接 ModelDial").click();
  for (const width of [900, 1224]) {
    await p.setViewportSize({ width, height: width === 900 ? 620 : 789 });
    for (const tab of ["授权接口", "ModelDial"]) {
      await btn(tab).click();
      for (const selector of ["dialog", ".feedDialog", ".feedBtns"]) {
        assert(
          await $(selector).evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
          selector,
        );
      }
    }
  }
  await btn("连接并每天更新").click();
  await p.keyboard.press("Escape");
  assert(await $("dialog").isVisible());
  await btn("管理来源").waitFor();
  assert.equal(await count("connect"), 1);
  assert.notEqual(initial, await cost());
  assert.equal(
    (await p.locator(".planOptions b").allInnerTexts()).filter((v) => v === "—")
      .length,
    0,
  );
  const connected = await cost();
  assert.match(await $(".feedStrip").innerText(), /9 项/);
  assert.match(await $(".feedStrip").innerText(), /每天更新/);
  await $(".feedStrip").evaluate((n) => n.scrollIntoView({ block: "center" }));
  await shot("feed-plans");
  await $(".baselineInfo summary").click();
  assert.match(
    await $(".baselineInfo").innerText(),
    /ModelDial 网页 · 2026-01-10/,
  );
  assert.match(await $(".baselineInfo").innerText(), /Plus 5 小时单独等值/);
  assert.equal(
    await p.evaluate(() =>
      Object.keys(localStorage).some((v) =>
        /online|feed|subscription|Import/.test(v),
      ),
    ),
    false,
  );
  await go("realtime");
  const row = p
    .locator(".feedTable tbody tr")
    .filter({ hasText: /Pro 100/ })
    .first();
  await row.click();
  await p.waitForSelector("dialog .priceLines");
  const formula = await $("dialog").innerText();
  assert.match(formula, /ModelDial 网页 · 2026-01-10/);
  assert.match(formula, /月度 API 等值/);
  assert.doesNotMatch(formula, /自填/);
  await p.keyboard.press("Escape");
  await go("settings");
  await btn("管理来源").click();
  await btn("改为手动更新").click();
  await btn("开启每天更新").waitFor();
  await btn("开启每天更新").click();
  await btn("改为手动更新").waitFor();
  assert.equal(await count("auto"), 2);
  await btn("更换来源").click();
  await btn("授权接口").click();
  assert(await btn("只读取一次").isDisabled());
  await $("input[type=url]").fill("https://example.org/estimates");
  await $("input[type=password]").fill("fixture-only");
  await p.evaluate(() => (window.feedReject = true));
  await btn("只读取一次").click();
  await p.getByRole("alert").filter({ hasText: "拒绝访问" }).first().waitFor();
  assert.equal(await $("input[type=password]").inputValue(), "");
  await btn("返回").click();
  assert.match(await $(".feedSummary").innerText(), /ModelDial/);
  await btn("完成").click();
  await go("models");
  assert.equal(await cost(), connected);
  await p.evaluate(() => (window.sourceOffline = true));
  await p.clock.fastForward(65000);
  await btn("立即更新").click();
  await $("span.badge.amber").waitFor();
  assert.equal(await cost(), connected);
  await btn("管理来源").click();
  await shot("feed-cache");
  await btn("完成").click();
  await p.evaluate(() => {
    window.sourceOffline = false;
    window.mockSourceReady();
  });
  await p.waitForFunction(() =>
    document.querySelector(".feedStrip").innerText.includes("2026-01-11"),
  );
  assert.notEqual(await cost(), connected);
  assert.equal(await count("status"), 2);
  assert.equal(await count("refresh"), 1);
  await btn("管理来源").click();
  await btn("断开来源").click();
  await btn("取消").click();
  await btn("断开来源").click();
  await btn("确认断开").click();
  await btn("连接 ModelDial").waitFor();
  assert.equal(await cost(), initial);
  await btn("连接 ModelDial").click();
  await btn("授权接口").click();
  await p.evaluate(() => (window.feedReject = false));
  await $("input[type=url]").fill("https://example.org/estimates");
  await btn("只读取一次").click();
  await btn("管理来源").waitFor();
  assert.match(await $(".feedStrip").innerText(), /example.org/);
  assert.match(await $(".feedStrip").innerText(), /手动更新/);
  await go("realtime");
  await row.click();
  await p.waitForSelector("dialog .priceLines");
  const readReceipt = () => $("dialog").innerText();
  const pinned = await readReceipt();
  assert.match(pinned, /授权接口 · 2026-01-10/);
  await p.evaluate(() => window.mockSourceReady());
  await wait(350);
  assert.equal(await readReceipt(), pinned);
  await p.keyboard.press("Escape");
  await go("models");
  assert.match(await $(".feedStrip").innerText(), /2026-01-11/);
  await go("realtime");
  await row.click();
  await p.waitForSelector("dialog .priceLines");
  assert.match(await readReceipt(), /授权接口 · 2026-01-11/);
  await p.keyboard.press("Escape");
  assert.equal(
    await p.evaluate(() =>
      calls.some((c) =>
        ["save", "configure", "send", "radar", "open"].includes(c.op),
      ),
    ),
    false,
  );
  console.log(
    "PASS source consent, same-page repricing, credential handling, update clock, stale-cache fallback, disconnect and original calibration.",
  );
}
check.emptyBenchmarks = true;
run(check, new Date((1797918254 - 16) * 1000).toISOString()).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
