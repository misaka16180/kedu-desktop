require("./harness.cjs")(async ({ p, assert, go, wait, shot }) => {
  const btn = (s) => p.getByRole("button", { name: s, exact: true }).first();
  const text = (s) => p.locator(s).first().innerText();
  await go("realtime");
  await p.waitForSelector(".feedTable tbody tr");
  await wait(550);
  await shot("native81");
  assert.equal(
    await p.evaluate(() => calls.filter((c) => c.op === "ccfeed").length),
    0,
  );
  await p.locator(".feedTable tbody tr").first().click();
  await p.waitForSelector("dialog .priceLines");
  await shot("receipt81");
  await p.keyboard.press("Escape");
  await btn("CC Switch").click();
  await p.locator(".feedTable .badge").first().waitFor();
  await wait(550);
  await shot("proxy81");
  const row = await text(".feedTable tbody tr");
  assert(
    row.includes("¥0.98") && row.includes("1,702") && row.includes("18.2 s"),
    row,
  );
  const n = () => text(".liveMetrics button[data-metric=count] b");
  const old = await n();
  await p.evaluate(() => (window.extra = 1));
  await p.waitForFunction(
    (x) =>
      document.querySelector(".liveMetrics button[data-metric=count] b")
        .innerText !== x,
    old,
    { timeout: 5200 },
  );
  assert.equal(Number(await n()), Number(old) + 1);
  await p.locator(".feedWrap").evaluate((e) => (e.scrollTop = 95));
  await btn("恢复更新").waitFor();
  await p.evaluate(() => (window.extra = 2));
  await wait(2050);
  assert.equal(Number(await n()), Number(old) + 1);
  await btn("恢复更新").click();
  await wait();
  assert.equal(Number(await n()), Number(old) + 2);
  await p.getByLabel("筛选状态").selectOption("err");
  assert(
    (await p.locator(".feedTable tbody .badge").allTextContents()).every(
      (x) => x === "502",
    ),
  );
  await btn("清除筛选 ×").click();
  await btn("分时统计").click();
  await p.locator(".periodBars .barSlot.focused").click();
  await p.waitForSelector(".livePanel .selectedTime");
  await p.locator(".livePanel .selectedTime").click();
  await btn("实时波形").click();
  await btn("人民币").click();
  await btn("显示美元").click();
  await wait();
  assert((await text(".feedTable tbody tr")).includes("$0.14"));
  await p.evaluate(() => window.hostNav("hide"));
  await wait(350);
  const count = () =>
    p.evaluate(
      () =>
        calls.filter((c) => ["pulse", "ccfeed", "ledger"].includes(c.op))
          .length,
    );
  const prior = await count();
  await wait(1900);
  assert.equal(prior, await count());
  await p.evaluate(() => window.hostNav("visible"));
  await wait();
  await p.setViewportSize({ width: 682, height: 468 });
  await shot("small81");
  await btn("Codex 独立统计").click();
  await wait(100);
  assert.equal(await p.locator(".feedTable .badge").count(), 0);
  assert.equal(
    await p.evaluate(() =>
      calls.some((c) =>
        ["configure", "save", "send", "change", "adopt"].includes(c.op),
      ),
    ),
    false,
  );
  console.log(
    "PASS independent by default, local prices, opt-in CC feed, append, freeze, status and period filters, currency, hide, source isolation",
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
