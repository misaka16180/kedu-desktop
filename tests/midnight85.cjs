const run = require("./harness.cjs");
run(async ({ p, assert, wait }) => {
  const el = (s) => p.locator(s).first(),
    txt = (s) => el(s).innerText();
  const tab = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.evaluate(() => {
    const at = Math.floor(Date.now() / 1000);
    const m = "gpt-6.3-astra";
    window.testLedger = {
      at,
      meta: { x: ["跨日核对", "openai", m] },
      http: [],
      profile: "test85",
      scope: "1",
      events: [
        [
          at - 20,
          "x",
          m,
          5000,
          4000,
          900,
          0,
          "high",
          true,
          0,
          [state.quota.short.reset, state.quota.week.reset, "plus", 5, 64],
        ],
      ],
    };
    window.pushLedger = true;
  });
  await p.clock.fastForward(1900);
  await wait(340);
  const first = await txt(".portionTrigger .week b");
  assert.match(first, /≈/);
  await p.evaluate(() => {
    const e = testLedger.events[0].slice();
    e[0] = testLedger.at += 16;
    e[5] = 100;
    testLedger.events.unshift(e);
    window.pushLedger = true;
  });
  await p.clock.fastForward(16000);
  await wait(340);
  assert.equal(await p.evaluate(() => new Date().getHours()), 0);
  const second = await txt(".portionTrigger .week b");
  assert.notEqual(first, second);
  await el(".portionTrigger").click();
  assert.match(await txt("dialog .portionHead"), /1 \/ 1/);
  await p.keyboard.press("Escape");
  await wait(110);
  await tab("近 60 分钟");
  await el(".portionTrigger").click();
  assert.match(await txt("dialog .portionHead"), /2 \/ 2/);
  assert.equal(await p.locator("dialog .portionFilter").count(), 0);
  assert.doesNotMatch(await txt("dialog .portionDetail"), /跨期/);
  console.log(
    "PASS midnight: today rolled over, last hour retained both receipts. Same subscription cycle.",
  );
}, "2026-12-21T23:59:49").catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
