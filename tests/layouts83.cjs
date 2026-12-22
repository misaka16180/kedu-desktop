const sample = require("./sample83.cjs");
require("./harness.cjs")(async ({ p, assert, wait, go, shot }) => {
  let checked = 0,
    issues = [];
  async function validate(
    name,
    sizes = [
      [1224, 789],
      [1920, 1000],
      [1150, 745],
      [1100, 640],
      [1080, 585],
      [960, 480],
      [880, 470],
      [760, 570],
      [683, 454],
      [544, 350],
      [480, 339],
    ],
  ) {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await wait(70);
      const err = await p.evaluate(() => {
        const list = [];
        const active = (e) =>
          e.getBoundingClientRect().width > 0 &&
          e.getBoundingClientRect().height > 0;
        const fields =
          ".quotaItem,.quotaItem strong,.quotaItem small,.statTabs button,.statTabs b,.rateHeadline,.liveMetrics button,.liveMetrics b,.scopeBar,.quotaHead,.quotaLabel,.barsReadout,.smallSignal,.pulseScale,.leading,.rateValue,.barLegend,.barControls,.feedFooter,.miniBalance,.miniReset,.miniWindow,.miniTotals span,.barExtra,.sessionRow,.miniPeriod,.summaryGrid";
        for (const e of document.querySelectorAll(fields)) {
          if (!active(e)) continue;
          if (
            e.scrollWidth > e.clientWidth + 3 ||
            e.scrollHeight > e.clientHeight + 3
          )
            list.push([
              e.className || e.parentElement.className,
              "overflow",
              e.scrollWidth - e.clientWidth,
              e.scrollHeight - e.clientHeight,
            ]);
        }
        for (const group of document.querySelectorAll(
          ".pulseTimes,.barTimes,.quotaPeriod,.quotaItem,.rateHeadline,.liveMetrics,.statTabs,.miniPeriod,.quotaHead,.barExtra,.scopeBar,.sessionRow",
        )) {
          const items = [...group.children]
            .filter(active)
            .map((e) => e.getBoundingClientRect());
          for (let i = 0; i < items.length; i++) {
            const a = items[i];
            for (const b of items.slice(i + 1)) {
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
              )
                list.push([group.className, "overlap", i]);
            }
          }
        }
        const root = document.querySelector(".livePanel");
        if (root) {
          const last = root.querySelector(".feedFooter");
          if (
            last.getBoundingClientRect().bottom >
            root.getBoundingClientRect().bottom + 1
          )
            list.push([
              "footer clipped",
              Math.round(
                last.getBoundingClientRect().bottom -
                  root.getBoundingClientRect().bottom,
              ),
            ]);
          if (root.querySelector(".feedWrap").clientHeight < 120)
            list.push(["table too short"]);
        }
        const page = document.querySelector(".scroll");
        if (page.scrollWidth > page.clientWidth + 2)
          list.push(["horizontal scroll", page.scrollWidth - page.clientWidth]);
        return list;
      });
      if (err.length) issues.push([name, width, err.slice(0, 3)]);
      checked++;
    }
    await p.setViewportSize({ width: 1224, height: 789 });
  }
  await validate("dual");
  await p.getByLabel("迷你面板").click();
  await wait(120);
  await validate("miniPlus", [
    [424, 679],
    [385, 548],
    [350, 550],
    [320, 520],
  ]);
  await p.getByLabel("返回工作台").click();
  await sample(p, wait);
  await validate("weekly");
  await p
    .getByLabel("统计时段")
    .getByRole("button", { name: "近 30 天" })
    .click();
  await p.locator(".statTabs button[data-metric=member]").click();
  await validate("month");
  await go("realtime");
  await validate("rate");
  await p
    .getByLabel("波形时长")
    .getByRole("button", { name: "5 分钟", exact: true })
    .click();
  await p.locator(".pulseField").focus();
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("Enter");
  await p.getByRole("button", { name: "用量构成", exact: true }).click();
  await validate("pin");
  await p.getByRole("button", { name: "分时统计", exact: true }).click();
  await validate("barsSplit");
  await go("sessions");
  await validate("sessions");
  await p.locator(".sessionRow").first().click();
  await p.getByRole("button", { name: "会话波形", exact: true }).click();
  await validate("thread");
  console.log(
    "Layout checks",
    checked,
    "failed",
    issues.length,
    JSON.stringify(issues.slice(0, 14)),
  );
  assert.deepEqual(issues, []);
}, true).catch((e) => {
  console.error(String(e).slice(0, 440));
  process.exitCode = 1;
});
