const run = require("./harness.cjs");
const { scenario, at } = require("./scenario87.cjs");
run(
  async ({ p, assert, wait, go, shot }) => {
    const el = (s) => p.locator(s).first(),
      txt = (s) => el(s).innerText(),
      tab = (n) =>
        p.getByRole("button", { name: n, exact: true }).first().click();
    const tick = async (fixture) => {
      await p.evaluate(({ q, ledger }) => {
        Object.assign(state.quota, q);
        state.usage = {
          short: { state: "absent" },
          week: { state: "sparse", points: [[q.at, q.week.left]] },
        };
        window.testLedger = ledger;
        window.pushLedger = true;
      }, fixture);
      await p.clock.fastForward(16000);
      await wait(460);
    };
    const close = async () => {
      await p.keyboard.press("Escape");
      await wait();
    };
    const capture = async (name) => {
      await p.mouse.move(2, 8);
      await wait(180);
      await el("dialog[open]").screenshot({
        path: ".build/screens/" + name + ".png",
        animations: "disabled",
      });
    };
    const select = (i) => p.locator(".periodCards button").nth(i).click();
    const current = '.periodCards [aria-pressed="true"]';
    const visible = async () => {
      const overflow = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            "dialog[open],.portionReport,.portionFrame,.periodCards,.periodCards button,.portionEvidence,.portionEvidence>div,.excludedPortions,.portionHead,.portionFilter",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => [
            e.className,
            e.tagName,
            e.clientWidth,
            e.scrollWidth,
            e.innerText.slice(0, 55),
          ]),
      );
      assert.deepEqual(overflow, []);
    };
    const account = scenario();
    const original = structuredClone(account);
    original.q.plan = "prolite";
    original.q.week.left = 38;
    original.q.planPeriods = original.q.planPeriods.slice(0, 1);
    original.ledger.events = original.ledger.events.filter(
      (e) => e[0] <= at - 7400,
    );
    await tick(original);
    await tab("近 24 小时");
    await el(".portionTrigger").click();
    assert.match(await txt(".portionFrame.week"), /5\.0[23]%/);
    await tick(account);
    await el(".periodCards").waitFor({ timeout: 3000 });
    assert.equal(await p.locator(".periodCards button").count(), 2);
    assert.match(await txt(current), /Pro 200.*本期.*4\.01%/s);
    assert.match(await txt(".accountCheck"), /32%.*68%/s);
    assert.match(await txt(".portionRanks"), /新片素材/);
    assert.doesNotMatch(await txt(".portionRanks"), /建筑材质/);
    await el(".unassigned summary").click();
    assert.match(await txt(".unassigned"), /变更时间不明确/);
    await capture("upgrade87");
    await select(1);
    assert.match(await txt(current), /Pro 100.*历史/s);
    assert.equal(await p.locator(".accountCheck").count(), 0);
    assert.match(await txt(".portionRanks"), /建筑材质/);
    await tick(account);
    assert.match(await txt(current), /Pro 100/);
    await select(0);
    for (const [width, height] of [
      [1224, 789],
      [878, 622],
      [576, 444],
      [424, 660],
      [375, 576],
    ]) {
      await p.setViewportSize({ width, height });
      await wait(90);
      await visible();
    }
    await p.setViewportSize({ width: 1224, height: 789 });
    await close();
    assert.match(await txt(".portionTrigger"), /占本周额度.*4\.01%/s);
    assert.doesNotMatch(await txt(".portionTrigger"), /5 小时|累计/);
    const plus = scenario({ kind: "plus" });
    await tick(plus);
    assert.equal(await p.locator(".quotaPeriod").count(), 1);
    assert.doesNotMatch(await txt(".portionTrigger"), /5 小时/);
    await el(".portionTrigger").click();
    assert.match(await txt(".periodCards"), /Pro 200.*Plus/s);
    await capture("plus87");
    await tab("5 小时 · 历史");
    assert.equal(await p.locator(".accountCheck").count(), 0);
    assert.match(await txt(".historicalCycle"), /Plus/);
    await tab("每周");
    await close();
    const before = scenario({ kind: "week", onlyOld: true });
    await tick(before);
    assert.match(await txt(".portionTrigger"), /历史占比/);
    await el(".portionTrigger").click();
    assert.match(await txt(".historicalCycle"), /仅有历史/);
    assert.equal(await p.locator(".accountCheck").count(), 0);
    await tick(scenario({ kind: "week" }));
    assert.match(await txt(current), /本期.*0\.125%/s);
    assert.match(await txt(".periodCompare"), /上周同档参考/);
    assert.match(await txt(".accountCheck"), /已用 0%.*剩余 100%/s);
    await capture("weekly87");
    await close();
    await el(".quotaPeriod").click();
    assert.match(await txt(".usedLine"), /0\.125%/);
    assert.doesNotMatch(await txt(".usedLine"), /5\.0[23]%/);
    await close();
    await tick(scenario({ kind: "return" }));
    await el(".portionTrigger").click();
    assert.equal(await p.locator(".periodCards button").count(), 3);
    await visible();
    assert.match(await txt(current), /Pro 100.*本期/s);
    await select(2);
    assert.match(await txt(current), /Pro 100.*历史/s);
    assert.equal(await p.locator(".accountCheck").count(), 0);
    await close();
    assert.equal(
      await p.evaluate(
        () =>
          calls.filter((c) =>
            [
              "send",
              "adopt",
              "save",
              "configure",
              "openUsage",
              "receipt",
              "ccfeed",
              "change",
              "radar",
            ].includes(c.op),
          ).length,
      ),
      0,
    );
    console.log(
      "PASS 8.7 live switch in open panel, current vs historical, gap evidence, weekly-only, first minute, 3 phases and no writes.",
    );
  },
  new Date((at - 16) * 1000).toISOString(),
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
