const run = require("./harness.cjs");
const fixture = require("./window86.cjs");
const at = 1797918254;
run(
  async ({ p, assert, wait }) => {
    const frame = p.locator("dialog .portionFrame.week");
    const data = fixture(at);
    await p.evaluate(({ q, ledger }) => {
      Object.assign(state.quota, q);
      state.usage = {
        short: { state: "absent" },
        week: {
          state: "sparse",
          points: [
            [q.at - 200, 54],
            [q.at, 53],
          ],
        },
      };
      window.readyHistory = ledger;
      window.testLedger = {
        ...ledger,
        events: ledger.events.slice(0, 30),
        backfill: true,
      };
      window.pushLedger = true;
    }, data);
    await p.clock.fastForward(16000);
    await p.getByText("正在补齐历史", { exact: false }).first().waitFor();
    await p
      .getByRole("button", { name: "近 24 小时", exact: true })
      .first()
      .click();
    await p.locator(".portionTrigger").first().click();
    await p.waitForSelector("dialog .portionPending");
    assert.match(await frame.innerText(), /套餐参考/);
    await p.locator("dialog .portionRanks button").first().click();
    const row = await p
      .locator('dialog .portionRanks [aria-expanded="true"] .portionName')
      .innerText();
    const start = await p.evaluate(() => {
      const n = calls.length;
      window.pendingPage = { ...readyHistory, backfill: false };
      return n;
    });
    await p.waitForSelector("dialog .portionPending", {
      state: "detached",
      timeout: 3500,
    });
    assert.match(await frame.innerText(), /41\.31%/);
    assert.match(await frame.innerText(), /本机校准/);
    assert.match(
      await p.locator("dialog .rangeCheck").innerText(),
      /95% → 53%/,
    );
    assert.equal(
      await p
        .locator('dialog .portionRanks [aria-expanded="true"] .portionName')
        .innerText(),
      row,
    );
    const operations = await p.evaluate(
      (n) => calls.slice(n).map((c) => c.op),
      start,
    );
    assert(await p.evaluate(() => window.pendingPage === null));
    assert(!operations.includes("ledger"));
    assert(
      !operations.some((v) =>
        ["save", "send", "adopt", "receipt", "ccfeed"].includes(v),
      ),
    );
    await p.keyboard.press("Escape");
    await wait();
    assert.match(
      await p.locator(".portionTrigger").first().innerText(),
      /41\.31%/,
    );
    console.log(
      "PASS long-history update in an open dialog preserves expanded session and uses only the verified local delta.",
    );
  },
  new Date((at - 16) * 1000).toISOString(),
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
