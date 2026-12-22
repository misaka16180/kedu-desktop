// Exercise a push from the local ledger, not a change of page or a manual reload.
require("./harness.cjs")(async ({ p, assert, go, wait, shot }) => {
  const text = (s) => p.locator(s).first().innerText(),
    button = (n) => p.getByRole("button", { name: n, exact: true }).first();
  const step = async (ms) => {
    await p.clock.fastForward(ms);
    await wait(195);
  };

  const shown = () => text(".rateValue b");
  const readCount = () =>
    p.evaluate(
      () =>
        calls.filter((o) => ["pulse", "ledger", "ccfeed"].includes(o.op))
          .length,
    );
  await p.evaluate(() => {
    const t = Math.floor(Date.now() / 1000);
    window.testLedger = {
      meta: {
        s1: ["会话甲", "openai", "gpt-6.3-astra", false],
        s2: ["会话乙", "openai", "gpt-6.3-astra", false],
      },
      events: [],
      http: [],
      scope: "1",
      profile: "sample",
      at: t,
      skipped: 0,
    };
    window.pushLedger = true;
    window.addRow = (k, t, i, c, o, model = "gpt-6.3-astra") => {
      testLedger.at = t;
      testLedger.events.unshift([
        t,
        k,
        model,
        i,
        c,
        o,
        0,
        "high",
        true,
        0,
        [state.quota.short.reset, state.quota.week.reset, ""],
      ]);
      window.pushLedger = true;
    };
  });
  await step(1800);
  assert.equal(await shown(), "0");
  assert((await text(".rateWhen")).includes("暂未"));
  await p.evaluate(() => {
    const t = Math.floor(Date.now() / 1000);
    addRow("s1", t, 300, 260, 30);
    addRow("s2", t, 91, 60, 5);
  });
  await step(1850);
  assert.equal(await shown(), "426");
  await p
    .getByLabel("波形用量构成")
    .getByRole("button", { name: "排除缓存" })
    .click();
  assert.equal(await shown(), "106");
  await button("仅输出").click();
  assert.equal(await shown(), "35");
  await step(61000);
  assert.equal(await shown(), "0");
  assert((await text(".rateWhen")).includes("分钟前"));
  await p.evaluate(() => {
    const t = Math.floor(Date.now() / 1000);
    addRow("s2", t, 123, 100, 89);
  });
  await step(2000);
  assert.equal(await shown(), "89");
  await p.evaluate(() => window.hostNav("hide"));
  await wait(240);
  const prior = await readCount();
  await step(21000);
  assert.equal(prior, await readCount());
  await p.evaluate(() => window.hostNav("visible"));
  await wait(350);
  await go("realtime");
  await p.evaluate(() => (window.ledgerError = true));
  await step(2000);
  assert((await text(".rateWhen")).includes("上次读数"));
  const frozen = await p.locator(".pulseField").getAttribute("aria-valuemax");
  await step(7000);
  assert.equal(
    frozen,
    await p.locator(".pulseField").getAttribute("aria-valuemax"),
  );
  await p.evaluate(() => {
    window.ledgerError = false;
    const t = Math.floor(Date.now() / 1000);
    addRow("s1", t, 50, null, 100, "no-price");
  });
  await step(6200);
  assert((await text(".rateWhen")).includes("最近一笔"));
  await p.locator(".liveMetrics [data-metric=cache]").click();
  assert.equal(await shown(), "—");
  await p.getByPlaceholder("搜索会话、模型、套餐或 ID").fill("会话甲");
  await p.locator(".liveMetrics [data-metric=cost]").click();
  assert.equal(await shown(), "—");
  await p.getByPlaceholder("搜索会话、模型、套餐或 ID").fill("no-price");
  await button("分时统计").click();
  assert((await p.locator(".missingBar").count()) > 0);
  await button("清除筛选 ×").click();
  await button("实时波形").click();
  await p.locator(".liveMetrics [data-metric=total]").click();
  await button("冻结列表").click();
  const frozenVal = await shown();
  await p.evaluate(() =>
    addRow("s2", Math.floor(Date.now() / 1000), 600, 515, 95),
  );
  await step(2500);
  assert.equal(await shown(), frozenVal);
  await button("恢复更新").click();
  assert.notEqual(await shown(), frozenVal);
  await go("home");
  await p.evaluate(() => {
    state.quota.allowed = false;
    state.quota.blocked = true;
  });
  await step(16200);
  assert((await text(".lifetime")).includes("暂时受限"));
  await p.evaluate(() => {
    state.quota.unavailable = "api";
    state.quota.plan = null;
    state.quota.active = [];
  });
  await step(16200);
  assert.equal(await p.locator(".quotaPeriod").count(), 0);
  assert((await text(".noMeter")).includes("API 密钥"));
  await p.evaluate(() => {
    state.quota.unavailable = null;
    state.quota.allowed = true;
    state.quota.blocked = false;
    state.quota.plan = "plus";
    state.quota.active = ["short", "week"];
    state.rules.enabled = false;
    window.scope = "plus-account";
    testLedger.scope = window.scope;
    window.signal();
  });
  await wait(1050);
  await step(16200);
  assert.equal(await p.locator(".quotaPeriod").count(), 2);
  assert.equal(await p.locator(".thresholdTime").count(), 0);
  const mutations = await p.evaluate(
    () =>
      calls.filter((c) =>
        [
          "ccfeed",
          "configure",
          "send",
          "save",
          "adopt",
          "radar",
          "change",
        ].includes(c.op),
      ).length,
  );
  assert.equal(mutations, 0);
  console.log(
    "PASS no click needed for live increments, expiry, cache exclusion, gaps, failure/recovery, visibility, manual pause, blocked/absent plans",
  );
}, true).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
