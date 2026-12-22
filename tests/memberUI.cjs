require("./harness.cjs")(async ({ p, wait, shot, go, assert }) => {
  const button = (n) => p.getByRole("button", { name: n, exact: true }).first();
  const visible = (sel) => p.locator(sel).first().innerText();
  const close = async () => {
    await p.keyboard.press("Escape");
    await wait();
  };
  await p.evaluate(() => {
    window.example = true;
    let { quota, usage, rules } = state;
    quota.plan = "prolite";
    quota.active = ["week"];
    quota.week.left = 89;
    quota.short = { left: null, reset: null, state: "absent" };
    rules.minWeek = 5;
    Object.assign(usage.week, {
      rate: 2.52,
      state: "depletes",
      weak: true,
      eta: quota.at + 127143,
      fitSeconds: 10200,
      points: [
        [quota.at - 10000, 96],
        [quota.at - 3700, 91],
        [quota.at, 89],
      ],
    });
  });
  await p.clock.fastForward(16100);
  await wait(850);
  assert.equal(await p.locator(".gauge").count(), 1);
  assert(
    (await visible(".gauge")).includes("35 小时"),
    await visible(".gauge"),
  );
  assert((await visible(".quotaTile")).includes("Pro 100"));
  assert((await visible(".gauge")).includes("33 小时"));
  await shot("memberHome83");
  await p.locator(".gauge").click();
  await button("双倍").click();
  assert(
    (await visible(".scenario")).includes("17 小时 40 分钟"),
    await visible(".scenario"),
  );
  await shot("memberQuota83");
  await close();
  await p.locator(".planLink").click();
  await p.waitForSelector(".planOptions");
  await shot("plans83");
  await p
    .getByLabel("套餐对比范围")
    .getByRole("button", { name: "未折算" })
    .click();
  assert((await visible(".planOptions .current b")).includes("¥"));
  await p.locator(".membership .coverage .jump").first().click();
  await p.waitForSelector(".feedTable tbody tr");
  assert.equal(await p.getByLabel("筛选渠道").inputValue(), "@pending");
  assert.equal(await p.locator(".feedTable tbody tr").count(), 1);
  assert((await visible(".feedTable tbody tr")).includes("套餐待核实"));
  await go("models");
  assert.equal(await p.locator(".planOptions>div").count(), 4);
  assert((await visible(".planOptions .current")).includes("Pro 100"));
  const was = await visible(".valuationSummary b");
  await button("设置实付月费").click();
  await p.locator(".monthlyInput").fill("340");
  await button("保存月费").click();
  await wait();
  const changed = await visible(".valuationSummary b");
  assert(
    Math.abs(parseFloat(was.slice(1)) / 2 - parseFloat(changed.slice(1))) <=
      0.01,
    JSON.stringify([was, changed]),
  );
  assert.equal(
    await p.evaluate(() => localStorage.getItem("kedu.monthly.fake1.prolite")),
    "340",
  );
  await button("设置实付月费").click();
  await button("恢复标准价").click();
  await button("保存月费").click();
  await wait();
  assert.equal(await visible(".valuationSummary b"), was);
  await p.locator(".baselineInfo summary").click();
  await p.getByLabel("选择折算模型").selectOption("gpt-6.2-sol");
  assert((await visible(".baselineInfo")).includes("2300.00"));
  await button("> 272K").click();
  await go("realtime");
  await p.waitForSelector(".feedTable .hitCell");
  const body = await visible(".feedTable tbody tr");
  for (const text of [
    "99.8%",
    "234.7K",
    "OpenAI 官方",
    "Pro 100",
    "¥0.91",
    "¥0.04",
  ])
    assert(body.includes(text), body);
  await p.locator(".liveMetrics button[data-metric=member]").click();
  assert.equal(
    await p
      .locator(".liveMetrics button[data-metric=member]")
      .getAttribute("aria-pressed"),
    "true",
  );
  await wait(510);
  await shot("memberNative83");
  await p.locator(".feedTable tbody tr").first().click();
  await p.waitForSelector("dialog .priceLines");
  assert((await visible("dialog")).includes("2400.00"));
  await shot("receipt83");
  await close();
  await p.getByLabel("筛选渠道").selectOption("OpenAI 官方");
  assert.equal(
    await p.locator(".feedTable tbody tr").count(),
    await p.locator(".feedTable tbody tr .officialFlag").count(),
  );
  await button("清除筛选 ×").click();
  await go("models");
  await button("设置实付月费").click();
  await p.locator(".monthlyInput").fill("260");
  await button("保存月费").click();
  await p.evaluate(() => {
    window.scope = "B";
    state.quota.plan = "promax";
    state.quota.week.reset += 8000;
    window.signal();
  });
  await p.clock.fastForward(12500);
  await wait(400);
  await p.clock.fastForward(18000);
  await wait(510);
  const second = await visible(".membership .planChip");
  assert(second.includes("Pro 500") && !second.includes("260"), second);
  assert.equal(
    await p.evaluate(() => localStorage.getItem("kedu.monthly.fakeB.promax")),
    null,
  );
  assert(
    !(await p.evaluate(() =>
      calls.some((x) =>
        ["ccfeed", "send", "save", "configure", "radar", "change"].includes(
          x.op,
        ),
      ),
    )),
  );
  console.log(
    "PASS 8.3 Pro100, availability, threshold, interactive scenario, rebilling, exact screenshot, channels and account separation",
  );
}, true).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
