const fixture = require("./sample83.cjs");
require("./harness.cjs")(async ({ p, assert, wait, go, shot }) => {
  const el = (s) => p.locator(s).first(),
    text = (s) => el(s).innerText(),
    label = (s) => p.getByLabel(s, { exact: true }).first();
  const btn = (s) => p.getByRole("button", { name: s, exact: true }).first();
  const clickChart = async (percent, selector = ".pulseField") => {
    const rect = await el(selector).boundingBox();
    await p.mouse.move(
      rect.x + rect.width * percent,
      rect.y + rect.height * 0.48,
    );
    await p.mouse.click(
      rect.x + rect.width * percent,
      rect.y + rect.height * 0.48,
    );
  };
  const result = async (group, k) =>
    text(group + ' [data-metric="' + k + '"] b');
  const noWrites = async () =>
    assert.deepEqual(
      await p.evaluate(() =>
        calls
          .filter((r) =>
            [
              "send",
              "adopt",
              "change",
              "save",
              "configure",
              "ccfeed",
              "radar",
              "openUsage",
              "receipt",
            ].includes(r.op),
          )
          .map((r) => r.op),
      ),
      [],
    );
  const tick = async (ms) => {
    await p.clock.fastForward(ms);
    await wait(200);
  };
  await fixture(p, wait);
  assert.equal(await p.locator(".quotaPeriod").count(), 1);
  assert((await text(".allowance")).includes("约 29 小时"));
  assert((await text(".allowance")).includes("约 27 小时后"));
  assert.equal(await p.getByText(/会员/).count(), 0);
  const since = async () =>
    Number(await el(".pulseField").getAttribute("aria-valuemax"));
  const mark = await since();
  const raw = await el(".traceLine").getAttribute("d");
  await tick(2200);
  assert((await since()) >= mark + 2);
  assert.notEqual(await el(".traceLine").getAttribute("d"), raw);
  await el(".statTabs [data-metric=cache]").click();
  assert.equal(await el(".distribution").getAttribute("data-kind"), "cache");
  await btn("近 7 天").click();
  assert.equal(await el(".distribution").getAttribute("data-kind"), "cache");
  assert.equal(await label("波形时长").inputValue(), "900");
  await btn("今天").click();
  await el(".statTabs [data-metric=total]").click();
  await wait();
  const before = await result(".statTabs", "total");
  await el(".excludeCache").click();
  assert.equal(await el(".distribution").getAttribute("data-kind"), "net");
  assert.notEqual(await result(".statTabs", "total"), before);
  await el(".excludeCache").click();
  await el(".trimRange").click();
  assert.equal(await text(".barTimes span"), "00:00");
  await el(".trimRange").click();
  await label("分时统计粒度").selectOption("900");
  assert.equal(await el(".periodBars").getAttribute("data-step"), "900");
  await el(".periodBars").focus();
  await p.keyboard.press("Home");
  assert.equal(await el(".periodBars").getAttribute("aria-valuenow"), "1");
  await p.keyboard.press("ArrowRight");
  assert.equal(await el(".periodBars").getAttribute("aria-valuenow"), "2");
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".barSlot.pinned").count(), 1);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".barSlot.pinned").count(), 0);
  const peak = el(".barSlot.focused");
  const interval = await peak.evaluate((e) => [+e.dataset.from, +e.dataset.to]);
  await peak.click();
  await p.mouse.move(30, 41);
  await wait();
  assert.equal(await p.locator(".barSlot.pinned").count(), 1);
  await shot("picked83");
  await el(".goLog").click();
  await el(".selectedTime").waitFor();
  assert.equal(await el(".periodBars").getAttribute("data-step"), "900");
  const expected = await p.evaluate(
    ([x, y]) => testLedger.events.filter((e) => e[0] >= x && e[0] < y).length,
    interval,
  );
  assert.equal(await result(".liveMetrics", "count"), String(expected));
  await tick(3800);
  assert.equal(await result(".liveMetrics", "count"), String(expected));
  await btn("恢复更新").click();
  assert.equal(await p.locator(".selectedTime").count(), 0);
  await btn("实时波形").click();
  await btn("5 分钟").click();
  // Read both endpoints in the same frame. Each advances once a second.
  const [left, right] = await el(".pulseField").evaluate((e) => [
    Number(e.getAttribute("aria-valuemin")), Number(e.getAttribute("aria-valuemax"))
  ]);
  assert.equal(right-left,300);
  const bounds = await el(".pulseField").boundingBox();
  await p.mouse.move(
    bounds.x + bounds.width * 0.67,
    bounds.y + bounds.height / 2,
  );
  await el(".minuteTip").waitFor();
  await shot("waveHover83");
  await clickChart(0.67);
  await el(".selectedTime").waitFor();
  await p.mouse.move(77, 30);
  const selected = Number(
    await el(".pulseField").getAttribute("aria-valuenow"),
  );
  const n = await p.evaluate(
    (t) => testLedger.events.filter((e) => e[0] > t - 60 && e[0] <= t).length,
    selected,
  );
  assert.equal(await result(".liveMetrics", "count"), String(n));
  const base = await since();
  await tick(4600);
  assert.equal(await since(), base);
  await shot("waveTest83");
  await el(".pulseField").focus();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".selectedTime").count(), 0);
  await btn("仅输出").click();
  assert.equal(await btn("仅输出").getAttribute("aria-pressed"), "true");
  for (const k of ["member", "cost", "count", "cache", "total"]) {
    await el(".liveMetrics [data-metric=" + k + "]").click();
    assert.equal(
      await el(".liveMetrics [data-metric=" + k + "]").getAttribute(
        "aria-pressed",
      ),
      "true",
    );
    assert.equal(await p.locator(".wideSignal").count(), 1);
  }
  await btn("用量构成").click();
  assert((await text(".splitInfo")).includes("缓存读取"));
  await btn("用量构成").click();
  await go("home");
  await label("波形时长").selectOption("3600");
  await el(".smallSignal .tabs")
    .getByRole("button", { name: "排除缓存", exact: true })
    .click();
  await clickChart(0.84);
  await el(".selectedTime").waitFor();
  assert.equal(await btn("排除缓存").getAttribute("aria-pressed"), "true");
  assert.equal(await btn("1 小时").getAttribute("aria-pressed"), "true");
  await btn("恢复更新").click();
  await go("sessions");
  await shot("sessions83");
  await el(".sessionRow").click();
  await btn("会话波形").click();
  await el(".threadFilter").waitFor();
  const one = await text(".threadFilter b");
  const names = await p
    .locator(".feedTable tbody tr td:nth-child(2)")
    .allTextContents();
  assert(names.length > 0 && names.every((v) => v === one));
  await shot("sessionLive83");
  await el(".threadFilter button").click();
  assert.equal(await p.locator(".threadFilter").count(), 0);
  await go("hours");
  await btn("近 7 天").click();
  const h = await p.evaluate(() => new Date().getHours());
  const target = p.locator(".hbars button").nth(h - 1);
  const minutes = await p.evaluate(
    (h) =>
      testLedger.events.filter(
        (e) => new Date(e[0] * 1000).getHours() === h - 1,
      ).length,
    h,
  );
  await target.click();
  assert((await text(".timeSelection .cap")).includes(minutes + " 条记录"));
  await btn("收起").click();
  await el(".weekday").click();
  assert((await text(".timeSelection .cap")).includes("周一全天"));
  await btn("订阅成本估算").click();
  assert.equal(await p.locator(".timeSelection").count(), 0);
  await go("home");
  await p.getByLabel("迷你面板").click();
  await p.setViewportSize({ width: 424, height: 679 });
  assert.equal(await p.locator(".miniPeriod").count(), 1);
  await shot("singleMini83");
  await noWrites();
  console.log(
    "PASS source-independent live wave, honest scopes, time buckets, keyboard, hover, drilldown, freeze, session, mini, no writes",
  );
}, true).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
