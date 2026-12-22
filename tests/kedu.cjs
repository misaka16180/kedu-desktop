const test = require("./harness.cjs");
test(async ({ p, assert, go, shot, wait }) => {
  await p.waitForSelector(".periodBars");
  await wait(800);
  await shot("home8");
  await p.locator(".sourceInfo").click();
  await p.getByText("可读取用量文件").waitFor();
  await p.keyboard.press("Escape");
  await p.locator(".queueNums button").last().click();
  await p
    .locator(".tabs button[aria-pressed=true]")
    .filter({ hasText: "24h 有进展" })
    .waitFor();
  await go("home");
  const close = async () => {
    await p.keyboard.press("Escape");
    await wait();
  };
  await p.locator('.statTabs button[data-metric="hits"]').click();
  await p.locator(".periodBars .barSlot.focused").click();
  await p.locator(".goLog").click();
  await p.waitForSelector(".subtle");
  await p.locator(".subtle").click();
  await p.locator("select[aria-label='状态码']").selectOption("error");
  assert.equal(
    await p.locator(".dataTable td .badge").getByText("200").count(),
    0,
  );
  await shot("http8");
  await p.locator(".dataTable tbody tr").first().click();
  await p.getByText("准备到响应头").waitFor();
  await close();
  await go("hours");
  await p.getByRole("button", { name: "近 7 天", exact: true }).first().click();
  await p.locator(".heatGrid button.chosen").click();
  await wait(520);
  await shot("heat8");
  await go("sessions");
  await p.locator(".sessionRow").first().click();
  await shot("detail8");
  await p.getByRole("button", { name: "会话日志" }).click();
  await p.waitForSelector(".subtle");
  await p.waitForSelector(".dataTable tbody tr");
  assert.equal(new Set(await p.locator(".nameCell").allTextContents()).size, 1);
  await go("sessions");
  await p.locator(".sessionRow").first().click();
  await p.getByRole("button", { name: "续跑规则" }).click();
  await p.waitForSelector(".inspector .detailScroll");
  await go("sessions");
  await p.locator(".sessionRow").first().click();
  await p.locator("dialog").getByRole("button", { name: "安排消息" }).click();
  await p.waitForSelector("#to-plan[aria-current]");
  await go("models");
  await shot("models8");
  await p.locator(".rank>button").first().click();
  await p.locator("dialog .rank>button").first().click();
  await p.locator("dialog").getByText("会话日志").waitFor();
  await close();
  await go("home");
  await p.getByLabel("迷你面板").click();
  await p.setViewportSize({ width: 424, height: 680 });
  await shot("mini8");
  await p.getByLabel("返回工作台").click();
  await p.setViewportSize({ width: 1140, height: 740 });
  await p.getByLabel("浅色模式").first().click();
  await shot("light8");
  assert(
    !(await p.evaluate(() =>
      calls.some((c) =>
        [
          "adopt",
          "save",
          "configure",
          "send",
          "receipt",
          "change",
          "radar",
        ].includes(c.op),
      ),
    )),
  );
  console.log("PASS charts, requests, filters, session actions, mini, themes");
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
