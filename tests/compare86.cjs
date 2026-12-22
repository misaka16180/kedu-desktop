const run = require("./harness.cjs"),
  makeWindow = require("./window86.cjs");
const at = 1797918254;
async function compare({ q, ledger }, local = false) {
  await run(
    async ({ p, wait, go, shot, assert }) => {
      const el = (s) => p.locator(s).first(),
        txt = (s) => el(s).innerText();
      const tab = (n) =>
        p.getByRole("button", { name: n, exact: true }).first().click();
      const tick = async () => {
        await p.clock.fastForward(16000);
        await wait(460);
      };
      const close = async () => {
        await p.keyboard.press("Escape");
        await wait(130);
      };
      await p.evaluate(
        ({ q, ledger }) => {
          Object.assign(state.quota, q);
          state.rules.minWeek = 5;
          Object.assign(state.usage, {
            short: { state: "absent" },
            week: {
              state: "sparse",
              points: [
                [q.at - 200, 54],
                [q.at, 53],
              ],
            },
          });
          window.testLedger = ledger;
          window.pushLedger = true;
        },
        { q, ledger },
      );
      await tick();
      await tab("近 24 小时");
      await p.mouse.move(130, 11);
      assert.equal(await p.locator(".quotaPeriod").count(), 1);
      assert.match(await txt(".quotaPeriod"), /53%.*已用 47%/s);
      const trigger = await txt(".portionTrigger");
      assert.match(
        trigger,
        local === "full" ? /占周额度.*≈42\./s : /占周额度.*≈41\./s,
      );
      assert.doesNotMatch(trigger, /5 小时/);
      const prefix = local === "full" ? "full" : local ? "real" : "";
      await shot(prefix + "home86");
      await el(".portionTrigger").click();
      await p.mouse.move(130, 11);
      const snap = await txt("dialog");
      assert.doesNotMatch(snap, /5 小时额度|83%/);
      assert.match(snap, /本机校准/);
      assert.equal(await p.locator("dialog .portionFrame").count(), 1);
      assert.match(await txt(".accountCheck"), /本周已用 47%.*剩余 53%/s);
      assert.match(await txt(".rangeCheck"), /95% → 53%/);
      assert.match(
        await txt(".portionFrame strong"),
        local === "full" ? /42\.78%/ : local ? /41\.05%/ : /41\.31%/,
      );
      console.log(
        local ? "local replay" : "synthetic",
        trigger.replaceAll("\n", " "),
        await txt(".accountCheck"),
        await txt(".rangeCheck"),
      );
      await shot(prefix + "report86");
      await el(".excludedPortions summary").click();
      await p.mouse.move(130, 11);
      const why = await txt(".excludedPortions");
      assert.match(why, /12 笔/);
      assert.match(why, local === "full" ? /130 笔/ : /90 笔/);
      if (!local) {
        assert.match(why, /198 笔/);
        assert.match(why, /96 笔/);
      }
      await shot(prefix + "coverage86");
      await el(".portionRanks button").click();
      assert.match(await txt(".portionSub"), /新增输入/);
      for (const [width, height] of [
        [1224, 789],
        [878, 622],
        [580, 445],
        [424, 660],
      ]) {
        await p.setViewportSize({ width, height });
        await wait(90);
        assert.deepEqual(
          await p.evaluate(() =>
            [
              ...document.querySelectorAll(
                "dialog[open],.portionReport,.portionFrame,.portionEvidence,.portionEvidence>div,.portionSub,.excludedPortions,.portionHead",
              ),
            ]
              .filter((e) => e.scrollWidth - e.clientWidth > 2)
              .map((e) => e.className),
          ),
          [],
        );
      }
      await p.setViewportSize({ width: 1224, height: 789 });
      await close();
      if (local) return;
      await el(".quotaPeriod").click();
      assert.match(await txt(".usedLine"), /本期已用 47%/);
      await el(".currentBreakdown summary").click();
      await p.mouse.move(130, 11);
      await shot("window86");
      await close();
      await go("sessions");
      await tab("近 24 小时");
      assert.equal(await p.locator("option[value='short']").count(), 0);
      assert.equal(await p.locator(".sessionPortion .short").count(), 0);
      await go("realtime");
      await tab("近 24 小时");
      assert.equal(await txt(".portionTrigger"), trigger);
      await el(".portionColumn").click();
      assert.match(await txt(".portionFrame.week"), /本机校准/);
      await close();
      await go("home");
      await p.getByLabel("浅色模式").first().click();
      await el(".portionTrigger").click();
      await p.mouse.move(130, 11);
      await shot("light86");
      await close();
      await p.evaluate(() => {
        testLedger.events = testLedger.events.slice(0, 600).map((e, i) => {
          const x = e.slice();
          x[10] = [null, state.quota.week.reset, "prolite", null, 98];
          return x;
        });
        state.quota.week.left = 98;
        state.usage.week.points = [[state.quota.at, 98]];
        window.pushLedger = true;
      });
      await tick();
      await el(".portionTrigger").click();
      await p.mouse.move(120, 10);
      assert.equal(await p.locator("dialog .portionRanks").count(), 0);
      assert.match(await txt("dialog"), /估算与账号余量不符/);
      assert.doesNotMatch(await txt("dialog .portionFrame"), /10\.67/);
      await shot("conflict86");
      await close();
      assert.equal(
        await p.evaluate(
          () =>
            calls.filter((c) =>
              [
                "send",
                "adopt",
                "save",
                "change",
                "configure",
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
        "PASS report, exclusions, mixed-plan history, single session, scope, threshold conflict, themes and layout.",
      );
    },
    new Date((ledger.at - 16) * 1000).toISOString(),
  );
}
if (require.main === module)
  compare(makeWindow(at)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = compare;
