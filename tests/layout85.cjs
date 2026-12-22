const run = require("./harness.cjs");
run(async ({ p, go, wait, assert, shot }) => {
  const sizes = [
    [1224, 789],
    [1900, 1040],
    [1100, 690],
    [955, 580],
    [887, 544],
    [810, 529],
    [746, 429],
    [680, 540],
    [565, 417],
    [480, 339],
    [424, 658],
  ];
  let n = 0,
    issues = [];
  await p.evaluate(() => {
    state.quota.short.left = 100;
    state.quota.week.left = 9;
    state.rules.minWeek = 5;
    const at = Math.floor(Date.now() / 1000);
    const model = "gpt-6.3-astra";
    const meta = {},
      events = [];
    for (let i = 0; i < 390; i++) {
      let id = "id" + (i % 12);
      meta[id] = [
        "多会话测试与分析 · 会议记录与视频时间轴的索引校验及复盘，第" +
          ((i % 12) + 1) +
          "个本机任务",
        "openai",
        model,
      ];
      const t = at - 110 * i;
      const reset =
        state.quota.short.reset - 18000 * Math.floor((at - t + 3878) / 18000);
      events.push([
        t,
        id,
        model,
        88200,
        83800,
        390,
        0,
        "medium",
        true,
        0,
        [reset, state.quota.week.reset, "plus", null, null],
      ]);
    }
    window.testLedger = {
      at,
      profile: "sample",
      meta,
      events,
      http: [],
      scope: "1",
    };
  });
  await p.clock.fastForward(16000);
  await wait(510);
  const bad = async (name) => {
    await wait(70);
    const e = await p.evaluate(() => {
      const issues = [];
      const check = (s) =>
        [...document.querySelectorAll(s)].filter(
          (el) => el.getBoundingClientRect().width > 0,
        );
      for (const el of check(
        ".portionDetail,.portionCell,.portionColumn,.accountUsed,.portionHead,.balancePair,.quotaItem,.portionTrigger,.portionFrame,.sessionShareLine,.sessionRow,.sessionPortion,.portionReport,.portionFilter,.portionInline,.scopeBar,.barsReadout,.usedLine,.lineBar,.scroll,dialog[open]",
      )) {
        if (
          el.scrollWidth > el.clientWidth + 3 ||
          (el.scrollHeight > el.clientHeight + 3 &&
            el.matches(".quotaItem,.portionTrigger,.balancePair,.barsReadout"))
        )
          issues.push([
            el.className,
            el.scrollWidth - el.clientWidth,
            el.scrollHeight - el.clientHeight,
          ]);
      }
      for (const el of check(
        ".quotaItem,.sessionRow,.portionTrigger,.portionHead,.portionFilter,.portionFrame>div,.scopeBar,.barsReadout,.usedLine,.lineBar",
      )) {
        const a = [...el.children]
          .filter((c) => c.offsetWidth && c.offsetHeight)
          .map((c) => c.getBoundingClientRect());
        for (let j = 1; j < a.length; j++)
          for (let i = 0; i < j; i++)
            if (
              Math.min(a[i].right, a[j].right) -
                Math.max(a[i].left, a[j].left) >
                2 &&
              Math.min(a[i].bottom, a[j].bottom) -
                Math.max(a[i].top, a[j].top) >
                2
            )
              issues.push(["overlap", el.className, i, j]);
      }
      return issues;
    });
    if (e.length) issues.push([name, e.slice(0, 3)]);
    n++;
  };
  const size = async (label) => {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await bad(label + " " + width);
      if (width === 565 && ["live", "home", "sessions"].includes(label))
        await shot("small" + label + "85");
    }
    await p.setViewportSize({ width: 1224, height: 789 });
  };
  await size("home");
  await p.locator(".portionTrigger").first().click();
  await size("report");
  await p.keyboard.press("Escape");
  await go("sessions");
  await size("sessions");
  await p.locator(".sessionRow").first().click();
  await size("modal");
  await p.keyboard.press("Escape");
  await go("realtime");
  await size("live");
  await p.locator(".portionColumn").first().click();
  await size("receipt");
  await p.keyboard.press("Escape");
  await go("usage");
  await p.locator(".meter.short").click();
  assert.match(await p.locator(".usedLine").innerText(), /与账号余量不符/);
  assert.equal(await p.locator(".currentBreakdown").count(), 0);
  await p.keyboard.press("Escape");
  await p.locator(".meter.week").click();
  await p.locator(".currentBreakdown summary").first().click();
  await size("current");
  await p.keyboard.press("Escape");
  console.log("85 layout", n, issues.length, JSON.stringify(issues));
  assert.equal(issues.length, 0);
}, true).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
