const run = require("./harness.cjs");
async function check({ p, assert, wait, go, shot }) {
  const qa = (s) => p.locator(s).first();
  const btn = (name) => p.getByRole("button", { name, exact: true }).first();
  const price = () => qa(".valuationSummary b").innerText();
  const localValues = () =>
    p.evaluate(() =>
      JSON.parse(localStorage.getItem("kedu.localBenchmark.v1") || "{}"),
    );
  const ms = "gpt-6.3-astra";
  await p.evaluate(({ q, ledger }) => {
    Object.assign(state.quota, q);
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
  }, require("./window86.cjs")(1797918254));
  await p.clock.fastForward(16000);
  await wait(500);
  await btn("近 24 小时").click();
  await go("models");
  await p.waitForSelector(".planOptions");
  assert.deepEqual(await localValues(), {});
  assert.match(await qa(".membership").innerText(), /尚未设置月度基准/);
  assert(await btn("连接 ModelDial").isVisible());
  const initial = await price();
  assert.match(initial, /[0-9]/);
  assert.deepEqual(await p.locator(".planOptions b").allInnerTexts(), [
    "—",
    initial,
    "—",
    "—",
  ]);
  assert.match(
    await qa(".planOptions .current .planEvidence").innerText(),
    /本机校准/,
  );
  await shot("calibration-clean");
  await btn("设置折算基准").click();
  const fields = p.locator(".benchFields input");
  assert.equal(await fields.count(), 5);
  assert(await btn("保存基准").isDisabled());
  await fields.nth(1).fill("0");
  await btn("保存基准").click();
  assert.match(await qa("dialog [role=alert]").innerText(), /0.01/);
  assert.deepEqual(await localValues(), {});
  await fields.nth(1).fill("5000");
  for (const width of [895, 1224]) {
    await p.setViewportSize({ width, height: 740 });
    await wait();
    assert(
      await qa("dialog").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
  }
  await shot("local-benchmark");
  await btn("保存基准").click();
  await wait(200);
  assert.deepEqual((await localValues())[ms], [null, 5000, null, null, null]);
  assert.notEqual(await price(), initial);
  const compare = await p.locator(".planOptions b").allInnerTexts();
  assert.match(compare[1], /[0-9]/);
  assert.equal(compare.filter((s) => s === "—").length, 3);
  await btn("设置折算基准").click();
  assert.equal(await fields.nth(1).inputValue(), "5000");
  await btn("全部留空").click();
  await btn("保存基准").click();
  await wait(200);
  assert.deepEqual(await localValues(), {});
  assert.equal(await price(), initial);
  assert.equal(
    await p.evaluate(
      () =>
        calls.filter((c) =>
          [
            "send",
            "save",
            "configure",
            "ccfeed",
            "radar",
            "change",
            "adopt",
          ].includes(c.op),
        ).length,
    ),
    0,
  );
  console.log(
    "PASS clean first run, calibrated weekly cost, model-only override, validation, reset and no delivery.",
  );
}
check.emptyBenchmarks = true;
run(check, new Date((1797918254 - 16) * 1000).toISOString()).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
