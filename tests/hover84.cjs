const run = require("./harness.cjs");
run(async ({ p, go, wait, assert, shot }) => {
  const tip = () => p.locator("#kedu-hover-detail");
  const noTip = async () => assert.equal(await tip().count(), 0);
  await p.locator(".quotaHead .hint").hover();
  assert.match(await tip().innerText(), /每小时/);
  await p.locator(".signalHead .hint").hover();
  assert.match(await tip().innerText(), /60 秒/);
  await p.locator(".signalHead .hint svg").hover();
  assert.match(await tip().innerText(), /60 秒/);
  await p.keyboard.press("Escape");
  await noTip();
  await p.getByLabel("迷你面板", { exact: true }).hover();
  assert.equal(await tip().innerText(), "迷你面板");
  await p.mouse.move(300, 10);
  await noTip();
  const rect = (s) => p.locator(s).first().boundingBox();
  const check = async (s) => {
    const b = await rect(s);
    for (const frac of [0.1, 0.3, 0.65, 0.99, 0.03]) {
      const x = b.x + b.width * frac;
      await p.mouse.move(x, b.y + b.height * 0.5);
      const c = await p
        .locator(s)
        .first()
        .evaluate((el, frac) => {
          const [lo, hi, actual] = ["min", "max", "now"].map(
            (t) => +el.getAttribute("aria-value" + t),
          );
          const expected = el.classList.contains("periodBars")
            ? Math.floor(frac * hi) + 1
            : Math.round(lo + (hi - lo) * frac);
          return Math.abs(expected - actual);
        }, frac);
      assert(c <= 5, s + " cursor " + c);
    }
  };
  await check(".periodBars");
  await check(".pulseField");
  await go("realtime");
  const row = p.locator(".feedTable tbody tr").first();
  await row.locator(".hitCell").hover();
  assert.match(await tip().innerText(), /输入 Tokens/);
  await row.locator("td").nth(2).hover();
  assert.doesNotMatch(await tip().innerText(), /输入 Tokens/);
  await row.click();
  const dialogHint = p.locator("dialog [data-help]").first();
  await dialogHint.hover();
  assert.equal(await p.locator("dialog .tooltip").count(), 1);
  await p.keyboard.press("Escape");
  await noTip();
  await go("hours");
  await p.getByRole("button", { name: "近 30 天", exact: true }).click();
  await p.evaluate(() => {
    const t = Math.floor(Date.now() / 1000),
      events = [],
      meta = {};
    for (let i = 0; i < 32000; i++) {
      let k = "s" + (i % 50);
      meta[k] = ["模拟会话 " + k, "openai", "gpt-6.3-astra"];
      events.push([
        t - i * 72,
        k,
        "gpt-6.3-astra",
        15560,
        15300,
        770,
        58,
        "high",
        true,
        0,
        [state.quota.short.reset, state.quota.week.reset, ""],
      ]);
    }
    window.testLedger = {
      scope: "1",
      at: t,
      events,
      meta,
      skipped: 0,
      forks: 0,
      http: [],
    };
  });
  await p.getByLabel("刷新", { exact: true }).first().click();
  await wait(650);
  await p.locator(".heatGrid button").first().click();
  const pinned = await p.locator(".timeSelection .cap").innerText();
  // With 50 pinned rows the summary buttons are off screen in a normal
  // viewport. Keep every simulated mouse target visible, as required by
  // the inspector. Native pointer movement is tested at four sizes below.
  assert(
    await p
      .locator(".weekSummary button")
      .last()
      .evaluate((b) => b.getBoundingClientRect().top >= innerHeight),
  );
  await p
    .locator(".weekSummary button")
    .last()
    .dispatchEvent("pointerover", { pointerType: "mouse" });
  await noTip();
  await p.setViewportSize({ width: 1224, height: 1440 });
  await wait(100);
  const res = await p.evaluate(() => {
    const data = [...document.querySelectorAll("[data-index]")];
    if (
      data.length !== 199 ||
      data.some((el) => {
        const r = el.getBoundingClientRect();
        return r.top < 0 || r.bottom > innerHeight;
      })
    )
      throw Error("outside test viewport");
    let bad = 0,
      latencies = [],
      prev = null;
    for (let j = 0; j < 398; j++) {
      const i = (j * 61) % 199,
        target = data[i];
      const start = performance.now();
      if (prev)
        prev.dispatchEvent(
          new PointerEvent("pointerout", {
            bubbles: true,
            relatedTarget: target,
            pointerType: "mouse",
          }),
        );
      target.dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          relatedTarget: prev,
          pointerType: "mouse",
        }),
      );
      const tip = document.querySelector(".tooltip"),
        info = document.querySelector(".plotInfo").textContent;
      if (
        !tip?.textContent.includes(target.dataset.caption) ||
        !tip.textContent.includes(target.dataset.help) ||
        !info.includes(target.dataset.caption)
      )
        bad++;
      latencies.push(performance.now() - start);
      prev = target;
    }
    prev.dispatchEvent(
      new PointerEvent("pointerout", {
        bubbles: true,
        relatedTarget: null,
        pointerType: "mouse",
      }),
    );
    latencies.sort((a, b) => a - b);
    return {
      bad,
      p95: latencies[378],
      median: latencies[199],
      count: latencies.length,
      remaining: document.querySelectorAll(".tooltip").length,
    };
  });
  assert.equal(res.bad + res.remaining, 0);
  assert.equal(pinned, await p.locator(".timeSelection .cap").innerText());
  console.log(
    "Same-event tooltip + inline cursor, 32k events",
    JSON.stringify(res),
  );
  await p.locator(".timeSelection .jump").click();
  for (const [width, height] of [
    [1224, 789],
    [870, 540],
    [620, 470],
    [480, 339],
  ]) {
    await p.setViewportSize({ width, height });
    const idx = p.locator(".heatGrid button");
    for (const i of [0, 23, 144, 167]) {
      const e = idx.nth(i);
      await e.scrollIntoViewIfNeeded();
      await wait(70);
      await e.hover();
      const box = await tip().boundingBox(),
        title = await e.getAttribute("data-caption");
      assert(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= height,
        JSON.stringify({ width, height, box, title }),
      );
      assert((await tip().innerText()).includes(title));
    }
  }
  await p.setViewportSize({ width: 1224, height: 789 });
  await p.getByLabel("浅色模式", { exact: true }).first().click();
  await wait(180);
  await p.locator(".heatGrid button").nth(36).hover();
  await shot("light84");
  const before = await p.locator(".plotInfo").innerText();
  await p.mouse.move(296, 21);
  assert.notEqual(before, await p.locator(".plotInfo").innerText());
  await noTip();
  assert.equal(
    await p.evaluate(
      () =>
        calls.filter((x) =>
          [
            "send",
            "save",
            "configure",
            "receipt",
            "ccfeed",
            "adopt",
            "change",
          ].includes(x.op),
        ).length,
    ),
    0,
  );
  console.log(
    "PASS hover in dense charts, native title replacements, modal help, cache, axes, keyboard dismissal, fixed edge positioning; no mutations",
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
