const run = require("./harness.cjs");
run(async ({ p, wait, go, shot, assert }) => {
  const el = (s) => p.locator(s).first(),
    txt = (s) => el(s).innerText();
  const tick = async () => {
    await p.clock.fastForward(16000);
    await wait(370);
  };
  const close = async () => {
    await p.keyboard.press("Escape");
    await wait(110);
  };
  const tab = async (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.evaluate(() => {
    const at = Math.floor(Date.now() / 1000),
      meta = {},
      events = [];
    const S = at + 9000,
      W = at + 360000;
    Object.assign(state.quota, {
      plan: "plus",
      active: ["short", "week"],
      short: { left: 34, reset: S },
      week: { left: 77, reset: W },
    });
    state.rules.minWeek = 5;
    Object.assign(state.usage, {
      short: { state: "sparse", points: [[at, 34]] },
      week: { state: "sparse", points: [[at, 77]] },
    });
    const names = [
      "图表联动与交互优化",
      "用量统计 · 方案复核",
      "制作项目展示视频",
      "课件与演示文稿",
      "审核导出文件",
      "整理会话索引",
    ];
    for (let j = 0; j < names.length; j++)
      meta["s" + j] = [names[j], j % 2 ? "openai" : "custom", "gpt-6.3-astra"];
    for (let j = 0; j < 360; j++) {
      const id = "s" + [1, 0, 3, 2, 0, 1, 0, 4, 2, 5, 0, 1, 0][j % 13];
      const i =
        53000 +
        Math.round(
          (1 + Math.cos(j * 0.05)) * 17000 + 7500 * Math.sin((j * 3.14) / 3),
        );
      const cached = Math.floor(i * (0.987 + 0.002 * Math.sin(j * 0.3)));
      const m = j % 43 === 12 ? "ccs-sample/gpt-6.3-astra" : "gpt-6.3-astra";
      const windows =
        j % 69 === 14
          ? null
          : [
              S + (j % 27),
              W + (j % 13),
              "plus",
              34 + Math.floor(j / 6),
              77 + Math.floor(j / 36),
            ];
      const t =
        at -
        Math.round(j * 24 + 40 * Math.sin(j * 0.29) + 8 * Math.sin(j * 1.4));
      events.push([
        t,
        id,
        m,
        i,
        cached,
        120 + ((j * 31) % 195),
        0,
        "high",
        true,
        0,
        windows,
      ]);
    }
    const http = events
      .filter((e, i) => i % 7 !== 3)
      .map(([t, id, m], i) => [
        t,
        id,
        m,
        i % 145 === 14 ? 502 : 200,
        1230 + (i % 25) * 16,
        "local",
        i,
      ]);
    window.testLedger = {
      at,
      meta,
      events,
      http,
      scope: "1",
      profile: "test85",
      skipped: 0,
      forks: 0,
    };
  });
  await tick();
  await p.mouse.move(15, 30);
  assert.equal(await p.locator(".accountUsed").count(), 2);
  assert.deepEqual(await p.locator(".accountUsed").allTextContents(), [
    "已用 66%",
    "已用 23%",
  ]);
  const both = await txt(".portionTrigger");
  console.log("dual account", both.replaceAll("\n", " "));
  assert(both.includes("5 小时") && both.includes("周") && both.includes("%"));
  await shot("home85");
  await el(".portionTrigger").click();
  assert.equal(await p.locator("dialog .portionFrame").count(), 2);
  assert.match(await txt("dialog .portionFrame.week"), /本机校准/);
  const first = await txt(".portionRanks div");
  await tab("5 小时");
  assert.notEqual(first, await txt(".portionRanks div"));
  await p.mouse.move(20, 20);
  await shot("report85");
  await el(".portionRanks button").click();
  assert.match(await txt(".portionSub"), /新增输入/);
  await close();
  const bars = await el(".periodBars").boundingBox();
  await p.mouse.move(bars.x + bars.width * 0.8, bars.y + 37);
  assert.match(await txt(".barsReadout"), /周/);
  await go("realtime");
  await el(".portionColumn .portionCell").waitFor();
  await p.mouse.move(50, 10);
  const short = await txt(".portionColumn .short b"),
    week = await txt(".portionColumn .week b");
  const start = await txt(".scopeBar .portionTrigger");
  assert.notEqual(short, week);
  assert.match(short, /^0\./);
  await shot("live85");
  await el(".portionColumn").click();
  assert((await txt("dialog .portionFrame.short")).includes(short));
  assert((await txt("dialog .portionFrame.week")).includes(week));
  assert.match(await txt("dialog .portionFormula"), /\$0\.\d+ ÷ \$/);
  await shot("receipt85");
  await close();
  await tab("冻结列表");
  await el(".livePanel .filters input").fill("用量统计");
  await wait(250);
  assert.equal(short, await txt(".portionColumn .short b"));
  assert.notEqual(start, await txt(".scopeBar .portionTrigger"));
  await el(".livePanel .filters input").fill("");
  await tab("恢复更新");
  await go("requests");
  await p
    .getByRole("button", { name: /^Token 用量/ })
    .first()
    .click();
  assert.equal(week, await txt(".portionColumn .week b"));
  await el(".portionColumn").click();
  assert((await txt("dialog .portionFrame.week")).includes(week));
  await close();
  await go("sessions");
  await p.getByLabel("会话排序").selectOption("week");
  const amounts = await p.locator(".sessionPortion .week b").allTextContents();
  assert.equal(amounts.length, 6);
  assert(
    amounts.every((v, i) => !i || parseFloat(v) <= parseFloat(amounts[i - 1])),
  );
  await p.mouse.move(105, 14);
  await shot("sessions85");
  await el(".sessionRow").click();
  assert((await txt("dialog .portionFrame.week")).includes(amounts[0]));
  assert.match(await txt("dialog table"), /占 5 小时额度/);
  await shot("session85");
  await close();
  await go("hours");
  await p.locator(".heatGrid button").first().waitFor();
  const cell = el(".heatGrid button[data-help*='≈']");
  await cell.hover();
  assert.match(await txt(".tooltip"), /5 小时.*周/s);
  await go("home");
  await p.evaluate(() => {
    const base = testLedger.events;
    const e = base[0].slice();
    e[0] -= 10080;
    e[10] = [
      state.quota.short.reset - 18000,
      state.quota.week.reset,
      "plus",
      16,
      89,
    ];
    base.push(e);
    window.pushLedger = true;
  });
  await tick();
  await el(".portionTrigger").click();
  assert.match(await txt("dialog .portionFrame.short"), /跨 2 期/);
  assert.doesNotMatch(await txt("dialog .portionFrame.week"), /跨/);
  await tab("5 小时");
  const pick = p.getByLabel("按重置时间筛选");
  assert.equal(await pick.locator("option").count(), 3);
  await pick.selectOption("1");
  assert.equal(await p.locator(".portionRanks button").count(), 1);
  await close();
  await p.evaluate(() => {
    const { quota } = state;
    quota.active = ["week"];
    quota.plan = "prolite";
    quota.short = { left: null, reset: null, state: "absent" };
    for (const e of testLedger.events)
      if (e[10]) {
        e[10][0] = null;
        e[10][2] = "prolite";
        e[10][3] = null;
      }
    window.pushLedger = true;
  });
  await tick();
  await p.mouse.move(150, 15);
  assert.equal(await p.locator(".quotaPeriod").count(), 1);
  assert.doesNotMatch(await txt(".portionTrigger"), /5 小时/);
  await el(".quotaPeriod").click();
  assert.match(await txt(".usedLine"), /近 5 小时占周额度/);
  await p.mouse.move(150, 15);
  await shot("weekly85");
  await el(".currentBreakdown summary").click();
  await el(".currentBreakdown .portionRanks button").click();
  assert.match(await txt(".currentBreakdown .portionSub"), /新增输入/);
  await p.mouse.move(150, 15);
  await shot("active85");
  await close();
  await el(".portionTrigger").click();
  assert.equal(await p.locator("dialog .portionFrame").count(), 1);
  assert.match(await txt("dialog .portionNote"), /没有 5 小时额度/);
  await close();
  await go("sessions");
  assert.equal(await p.locator(".sessionPortion .short").count(), 0);
  assert.equal(
    await p.evaluate(
      () =>
        calls.filter((c) =>
          [
            "send",
            "adopt",
            "configure",
            "save",
            "change",
            "ccfeed",
            "receipt",
            "openUsage",
            "radar",
          ].includes(c.op),
        ).length,
    ),
    0,
  );
  console.log(
    "PASS 5h/week, usage, live rows / filters, per-session sorting, receipt, heat, cross-cycle and weekly-only. No writes.",
  );
}, true).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
