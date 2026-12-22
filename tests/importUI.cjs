const run = require("./harness.cjs");
async function check({ p, assert, wait, go, shot }) {
  const qa = (s) => p.locator(s).first(),
    btn = (name) => p.getByRole("button", { name, exact: true }).first();
  const file = qa('dialog input[type="file"]');
  const choose = async (raw, name = "monthly.json") =>
    file.setInputFiles({
      name,
      mimeType: "application/json",
      buffer: Buffer.from(raw),
    });
  const mk = (period = "month", n = 3000) =>
    JSON.stringify({
      schema: "kedu-benchmark-v1",
      asOf: period === "month" ? "2026-01-01" : "2026-01-02",
      currency: "USD",
      period,
      models: {
        "gpt-6.3-astra": {
          plus: 330,
          pro100: n,
          pro200: 8000,
          pro500: 15500,
          plus5h: 50,
        },
        "gpt-6.2-sol": { plus: 225, pro100: 1600, pro200: 4000, pro500: 8000 },
      },
    });
  const store = () =>
    p.evaluate(() => localStorage.getItem("kedu.localImport.v1"));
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
  await wait(420);
  await btn("近 24 小时").click();
  await go("models");
  await p.waitForSelector(".planOptions");
  const initial = await qa(".valuationSummary b").innerText();
  await btn("导入基准").click();
  assert.equal(await store(), null);
  await choose("abc", "data.txt");
  await p.getByRole("alert").filter({ hasText: "JSON" }).first().waitFor();
  await choose("x".repeat(32769));
  await p.getByRole("alert").filter({ hasText: "32 KB" }).first().waitFor();
  await choose('{"bad":true}');
  await p.getByRole("alert").filter({ hasText: "模板" }).first().waitFor();
  await choose(mk());
  await btn("确认导入").waitFor();
  assert.equal(await p.locator(".importGrid tbody tr").count(), 9);
  assert.equal(await store(), null);
  await p.keyboard.press("Escape");
  assert.equal(await store(), null);
  for (const width of [895, 1224]) {
    await p.setViewportSize({ width, height: width < 1000 ? 635 : 790 });
    await btn("导入基准").click();
    await choose(mk());
    await btn("确认导入").waitFor();
    await wait();
    for (const selector of [
      "dialog",
      ".importGrid",
      ".fileStrip",
      ".fileFoot",
      ".benchActions",
    ]) {
      const box = await qa(selector).evaluate((el) => [
        el.scrollWidth,
        el.clientWidth,
      ]);
      assert(box[0] <= box[1] + 1, selector + ":" + box.join("/"));
    }
    await shot("import-preview-" + width);
    if (width === 895) await p.keyboard.press("Escape");
  }
  await btn("确认导入").click();
  await btn("管理导入").waitFor();
  const stored = await store();
  assert(stored && !stored.includes("monthly.json"));
  assert.notEqual(await qa(".valuationSummary b").innerText(), initial);
  assert.equal(
    (await p.locator(".planOptions b").allInnerTexts()).filter((s) => s === "—")
      .length,
    0,
  );
  await shot("import-accepted");
  await btn("设置折算基准").click();
  const field = p.locator(".benchFields input").nth(1);
  assert.equal(await field.inputValue(), "");
  assert.match(await field.getAttribute("placeholder"), /3000/);
  await field.fill("2000");
  await btn("保存基准").click();
  const manual = await qa(".valuationSummary b").innerText();
  await btn("管理导入").click();
  await choose(mk());
  await btn("确认导入").waitFor();
  assert(await btn("确认导入").isDisabled());
  await choose(mk("week", 900));
  await p
    .locator("dialog")
    .getByText(/已用每周/)
    .waitFor();
  assert.match(await qa(".importGrid").innerText(), /保留手填/);
  await btn("确认导入").click();
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await qa(".valuationSummary b").innerText(), manual);
  assert.notEqual(await store(), stored);
  await btn("管理导入").click();
  await btn("恢复上一份").click();
  await btn("确认恢复").click();
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await store(), stored);
  await btn("管理导入").click();
  await btn("清除导入").click();
  await btn("确认清除").click();
  await btn("导入基准").waitFor();
  assert.deepEqual(JSON.parse(await store()), { active: null, backup: null });
  assert.equal(await qa(".valuationSummary b").innerText(), manual);
  assert.equal(
    await p.evaluate(
      () =>
        calls.filter((c) =>
          [
            "send",
            "configure",
            "radar",
            "save",
            "ccfeed",
            "change",
            "subscriptionGuide",
          ].includes(c.op),
        ).length,
    ),
    0,
  );
  await btn("ModelDial 雷达样本").click();
  await p.waitForSelector("dialog .radarPanel table");
  assert.equal(
    await p.evaluate(() => calls.filter((c) => c.op === "radarLocal").length),
    1,
  );
  assert.equal(
    await p.evaluate(() => calls.filter((c) => c.op === "radar").length),
    0,
  );
  await qa("dialog .radarSource summary").click();
  assert.match(await qa("dialog .radarSource").innerText(), /creativecommons/);
  await btn("更新测评样本").click();
  await qa("dialog .warnText").waitFor();
  assert.equal(
    await p.evaluate(() => calls.filter((c) => c.op === "radar").length),
    1,
  );
  assert.match(await qa("dialog table").innerText(), /gpt-6.3-astra/);
  assert.deepEqual(JSON.parse(await store()), { active: null, backup: null });
  await p.keyboard.press("Escape");
  await btn("查看订阅实测").click();
  await wait();
  assert.deepEqual(
    await p.evaluate(() =>
      calls
        .filter((c) => c.op === "subscriptionGuide")
        .map((c) => [c.ns, c.data]),
    ),
    [["desk", {}]],
  );
  console.log(
    "PASS import preview, cancel, replace, manual priority, weekly, undo, clear, sizing, no unintended host operation or upload.",
  );
}
check.emptyBenchmarks = true;
run(check, new Date((1797918254 - 16) * 1000).toISOString()).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
