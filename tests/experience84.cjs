const spin = require("./harness.cjs");
spin(async ({ p, assert, go, wait, shot }) => {
  const tick = async (n = 16000) => {
    await p.clock.fastForward(n);
    await wait(355);
  };
  const text = (s) => p.locator(s).first().innerText();
  const click = (s) => p.locator(s).first().click();
  await p.evaluate(() => {
    const t = Math.floor(Date.now() / 1000);
    const { quota, rules, usage } = state;
    quota.plan = "prolite";
    quota.active = ["week"];
    quota.week = { left: 82, reset: t + 487690 };
    quota.short = { state: "absent", reset: null, left: null };
    rules.minWeek = 5;
    usage.week = {
      state: "sparse",
      count: 4,
      points: [
        [t - 655, 83],
        [t - 535, 82],
        [t - 169, 82],
        [t, 82],
      ],
    };
    const meta = {
      a: ["仪表盘与数据分析 · 交互和性能", "custom", "gpt-6.3-astra"],
      b: ["剪辑与配乐时间线", "openai", "gpt-6.3-astra"],
      c: ["数字展厅与互动演示", "openai", "gpt-6.3-astra"],
    };
    const events = [],
      http = [];
    for (let j = 0; j < 2252; j++) {
      const ago = 8 * j + Math.round(7 * Math.sin(j * 0.11)),
        id = "aabc"[j % 4];
      const v = 81000 + Math.floor((123050 * (1 + Math.cos(j * 0.041))) / 2);
      const c = Math.floor(v * (0.982 + 0.011 * Math.cos(j * 0.7))),
        o = 277 + Math.floor(230 * Math.cos(j * 0.17));
      const left = 82 + Math.floor((ago + 360) / 900);
      events.push([
        t - ago,
        id,
        "gpt-6.3-astra",
        v,
        c,
        o,
        0,
        "high",
        true,
        0,
        [null, quota.week.reset + (j % 38), "", null, left],
      ]);
      if (j % 4 === 0)
        http.push([t - ago, id, "gpt-6.3-astra", 200, 234, "local", j]);
    }
    window.testLedger = {
      events,
      http,
      meta,
      at: t,
      scope: "1",
      profile: "sample",
      skipped: 0,
      forks: 0,
    };
  });
  await tick();
  await p.mouse.move(90, 30);
  assert.equal(await p.locator(".quotaPeriod").count(), 1);
  assert.match(await text(".lifetime"), /小时.*实测校准/s);
  assert.doesNotMatch(await text(".thresholdTime"), /等待|待估算/);
  await shot("home84");
  await click(".quotaPeriod");
  assert.match(await text("dialog"), /同一周期/);
  assert.match(await text(".timeMath"), /82% ÷/);
  await shot("detail84");
  await p.getByRole("button", { name: "近 1 分钟", exact: true }).click();
  assert.match(await text(".minuteNote"), /近 60 秒/);
  await shot("minute84");
  await p.getByText("预测依据和波动范围", { exact: true }).click();
  assert.equal(await p.locator("dialog .currentBreakdown[open]").count(), 0);
  assert.equal(await p.locator("dialog .projectionDetails[open]").count(), 1);
  await p.keyboard.press("Escape");
  await go("usage");
  assert.match(await text(".meter"), /实测校准/);
  await click(".meter");
  assert.match(await text("dialog"), /实测校准/);
  await p.keyboard.press("Escape");
  await go("hours");
  const rect = await p.locator(".heatGrid button").first().boundingBox();
  const primary = await p.evaluate(() => {
    const r = [...document.querySelectorAll(".heatGrid button")].find((b) =>
      b.dataset.help.includes("Tokens"),
    );
    return +r.dataset.index;
  });
  const pos = async (i) => {
    const box = await p.locator('[data-index="' + i + '"]').boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const inspect = async (i) => {
    await p.mouse.move(...(await pos(i)));
    const info = await p.evaluate((i) => {
      const n = document.querySelector('[data-index="' + i + '"]'),
        tip = document.querySelector(".tooltip"),
        r = tip?.getBoundingClientRect();
      return {
        label: n.dataset.caption,
        value: n.dataset.help,
        tip: tip?.innerText,
        readout: document.querySelector(".plotInfo").textContent,
        inside:
          !!r &&
          r.left >= 0 &&
          r.right <= innerWidth + 1 &&
          r.top >= 0 &&
          r.bottom <= innerHeight + 1,
        active: n.classList.contains("chosen"),
        native: n.hasAttribute("title"),
      };
    }, i);
    assert(
      info.inside &&
        info.tip.includes(info.label) &&
        info.tip.includes(info.value) &&
        info.readout.includes(info.label) &&
        !info.native,
      JSON.stringify(info),
    );
    if (i < 168) assert(info.active);
  };
  await inspect(primary);
  await p.mouse.click(...(await pos(primary)));
  const original = await text(".timeSelection .cap");
  await inspect(primary + 1);
  await shot("heat84");
  assert.equal(await text(".timeSelection .cap"), original);
  await p.mouse.move(45, 28);
  assert.equal(await p.locator(".tooltip").count(), 0);
  assert((await text(".plotInfo")).includes(original.split("\n")[0]));
  await click(".timeSelection .jump");
  const checks = await p.evaluate(() => {
    const ns = [...document.querySelectorAll(".heatGrid button")];
    let misses = 0;
    for (let i = 0; i < ns.length; i++) {
      const b = ns[i].getBoundingClientRect();
      const x =
        i % 24 === 23
          ? b.right - 0.2
          : (b.right + ns[i + 1].getBoundingClientRect().left) / 2;
      const y = b.top + b.height / 2;
      if (!document.elementFromPoint(x, y)?.closest("[data-index]")) misses++;
    }
    return misses;
  });
  assert.equal(checks, 0, "gaps should belong to one of the adjoining cells");
  await inspect(167);
  await p.mouse.move(10, 45);
  await inspect(0);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".tooltip").count(), 0);
  await p.locator(".heatGrid button").first().focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowDown");
  assert.equal(
    await p.evaluate(() => document.activeElement.dataset.index),
    "25",
  );
  assert((await text(".plotInfo")).includes("周二 01:00"));
  await p.keyboard.press("Enter");
  assert.match(await text(".timeSelection .cap"), /周二 01:00/);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".timeSelection").count(), 0);
  await p.mouse.move(48, 26);
  await p.locator(".weekday").last().scrollIntoViewIfNeeded();
  await inspect(198);
  await inspect(175);
  await p.locator(".heatGrid").scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: "订阅成本估算", exact: true }).click();
  await inspect(primary);
  assert.match(await text(".tooltip"), /¥/);
  await go("home");
  await p.locator(".statTabs button").first().hover();
  await p.locator(".tooltip").waitFor();
  const tip = await text(".tooltip");
  await p.locator(".statTabs button").nth(1).hover();
  assert.notEqual(await text(".tooltip"), tip);
  await p.mouse.move(70, 28);
  assert.equal(await p.locator(".tooltip").count(), 0);
  await p.getByLabel("迷你面板", { exact: true }).click();
  await p.setViewportSize({ width: 424, height: 649 });
  assert.match(await text(".miniPeriod"), /可用约/);
  await shot("mini84");
  await p.getByLabel("返回工作台", { exact: true }).click();
  await p.setViewportSize({ width: 1224, height: 789 });
  await p.evaluate(() => {
    const t = Math.floor(Date.now() / 1000);
    state.usage.week = { state: "warming", points: [[t, 82]] };
    testLedger.events = testLedger.events.slice(0, 20).map((e, i) => {
      e[0] = t - i * 8;
      e[10][4] = 82;
      return e;
    });
    testLedger.at = t;
    window.pushLedger = true;
  });
  await tick();
  assert.match(await text(".lifetime"), /参考粗估/);
  await shot("early84");
  await p.evaluate(() => (window.failMeter = true));
  await tick();
  assert.doesNotMatch(await text(".lifetime"), /每小时.*%/);
  assert.equal(
    await p.evaluate(
      () =>
        calls.filter((x) =>
          [
            "send",
            "save",
            "configure",
            "ccfeed",
            "radar",
            "adopt",
            "receipt",
            "change",
          ].includes(x.op),
        ).length,
    ),
    0,
  );
  console.log(
    "PASS calibrated 82% week-only ETA, 60 s what-if, meter details, current-only fallback, stale suppression; continuous 168 cells, pin, keyboard, hover, mini, no writes",
  );
}, true).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
