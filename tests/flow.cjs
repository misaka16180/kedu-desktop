require("./harness.cjs")(async ({ p, go, assert, wait, shot }) => {
  const B = (name) => p.getByRole("button", { name, exact: true }),
    click = async (name) => B(name).first().click(),
    btn = (q) => p.locator(q),
    count = (op) =>
      p.evaluate((op) => calls.filter((r) => r.op === op).length, op);
  const esc = () => p.keyboard.press("Escape"),
    entry = (i) => p.locator(".master .entry").nth(i).click();
  await go("activity");
  await p.locator(".bin").last().hover();
  await p.locator(".bin").last().click();
  assert.equal(await p.locator(".rows .entry").count(), 3);
  await p.locator(".rows .entry").nth(2).click();
  await p.waitForSelector(".trail");
  await shot("why");
  await go("home");
  await p.locator(".quotaPeriod").first().click();
  await p.waitForSelector("dialog .spark");
  await esc();
  await p.locator(".nextRow").click();
  await p.waitForSelector(".inspector .notice");
  await go("jobs");
  await entry(4);
  await click("改期");
  await p.locator("dialog textarea").fill("更新排班");
  await click("保存改期");
  await wait();
  assert.equal(await count("change"), 1);
  await go("auto");
  await p.getByLabel("5 小时门槛").fill("9");
  await p.locator(".detailScroll textarea").fill("继续，先检查进度");
  await p
    .getByRole("switch", { name: /随机等待后续跑/ })
    .check({ force: true });
  await p.getByLabel("最短等待（秒）").fill("40");
  await p.getByLabel("最长等待（秒）").fill("120");
  const wake=p.getByLabel("入队后如何唤醒");
  assert.equal(await wake.inputValue(),"never");
  await wake.selectOption("now");
  await wake.selectOption("stalled");
  await shot("random");
  await wake.scrollIntoViewIfNeeded();
  await shot("wake");
  await entry(1);
  await p.locator(".detailScroll textarea").fill("我的消息");
  await p.locator('[aria-label="会话随机等待"]').selectOption("off");
  await p.locator(".globalEntry").click();
  await go("home");
  await go("auto");
  assert.equal(
    await p.locator(".detailScroll textarea").inputValue(),
    "继续，先检查进度",
  );
  await click("核对并保存");
  await p.waitForSelector("dialog");
  await shot("review");
  await click("确认保存");
  await esc();
  assert(await p.locator("dialog").isVisible());
  assert(await p.locator("dialog .dh button").isDisabled());
  await p.evaluate(() => window.hostNav("jobs"));
  await wait(790);
  assert.equal(await count("configure"), 1);
  const settings = await p.evaluate(
    () => calls.find((r) => r.op === "configure").data,
  );
  assert.equal(settings.openAfter,false);
  assert.equal(settings.wakeStalled,true);
  assert.deepStrictEqual(settings.spread, [40, 120]);
  assert.deepStrictEqual(Object.values(settings.overrides)[0].spread, []);
  assert.equal(await p.locator("h1").textContent(), "自动续跑");
  assert.equal(await p.locator('[aria-label="5 小时门槛"]').inputValue(), "9");
  await go("plan");
  await entry(2);
  await entry(3);
  await p.locator(".inspector textarea").fill("排班草稿");
  await go("chat");
  await entry(0);
  await p.locator(".composeBox textarea").fill("主会话 1");
  await entry(1);
  await p.locator(".composeBox textarea").fill("主会话 2");
  await wait(280);
  assert.equal(
    await p.locator(".composeBox textarea").inputValue(),
    "主会话 2",
  );
  await entry(0);
  await wait(220);
  assert.equal(
    await p.locator(".composeBox textarea").inputValue(),
    "主会话 1",
  );
  await click("发送");
  await wait(100);
  await click("查回执");
  await wait(90);
  assert.equal(await count("send"), 1);
  assert.equal(await count("delivery"), 1);
  await go("plan");
  assert.equal(await p.locator(".inspector textarea").inputValue(), "排班草稿");
  await p.locator(".footer .primary").click();
  await click("保存排班");
  await wait(230);
  assert.equal(await count("save"), 1);
  assert.equal(await p.locator("h1").textContent(), "任务记录");
  await go("agents");
  await entry(0);
  await click("创建子代理");
  await click("预览请求");
  await click("确认请求创建");
  await wait(180);
  assert.equal(await count("childRequest"), 1);
  await click("发消息");
  await p.locator("dialog textarea").fill("test");
  await click("投递到信箱");
  await wait(90);
  assert.equal(await count("dmSend"), 1);
  await esc();
  await go("access");
  await click("代理接待");
  await click("规则与试算");
  await click("本机试算");
  await p.waitForSelector("dialog .notice");
  await esc();
  await click("启用");
  await click("确认");
  await wait(100);
  assert.equal(await count("routeSwitch"), 1);
  assert(await B("停用").isVisible());
  await go("usage");
  await p.locator(".entry").first().click();
  await p.waitForSelector("dialog");
  await esc();
  await go("settings");
  await click("暂停排班");
  await esc();
  assert.equal(await count("control"), 0);
  await p.keyboard.press("Control+k");
  await wait(400);
  await p.locator(".quick .entry").first().click();
  await wait(130);
  assert.equal(await p.locator("h1").textContent(), "会话");
  console.log(
    "PASS activity drilldown, time evidence, quota, rule preview, lock vs Esc/host, edit, select & draft, receipt, agent, access, search",
  );
});
