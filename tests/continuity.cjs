// Exercise the first-run UI and pass its exact submitted rules to a fake Codex.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
(async () => {
  const root = path.resolve(__dirname, "..");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "kedu-continuity-"));
  const browser = await chromium.launch({ channel:"msedge", headless:true });
  try {
    const html = path.join(work, "test.html");
    execFileSync(process.execPath, [path.join(root,"tools/offline.cjs"), html]);
    const source = fs.readFileSync(html,"utf8");
    const tag = "const { id, ns, op, data } = msg;";
    assert.equal(source.split(tag).length, 2);
    fs.writeFileSync(html, source.replace(tag, tag + "\n(window.calls ??= []).push(structuredClone(msg));"));
    const page = await browser.newPage({ viewport: {width:1224,height:800}, locale:"zh-CN" });
    page.setDefaultTimeout(6500);
    const errors = [], connections = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route(/^https?:/, route => { connections.push(route.request().resourceType()); return route.abort(); });
    const button = name => page.getByRole("button", {name,exact:true}).first();
    const calls = op => page.evaluate(op => window.calls.filter(x => x.op === op).map(x => x.data), op);
    // Advance only the fixture clock, keeping browser timers and UI input intact.
    const simulated = source.replace(tag,tag + `
window.exampleStep = (delta, op, data = {}) => {
      const seconds = at + delta;
      Date.now = () => seconds * 1000;
      respond("plan", op, data);
      return [demoResume.state, threads.get(demoResume.target.id).length];
    };`);
    const trial = path.join(work, "timeline.html");
    fs.writeFileSync(trial,simulated);
    for (const mode of ["complete", "pause", "cancel"]) {
      await page.goto(pathToFileURL(trial).href + "?run=" + mode);
      await page.waitForFunction(() => !!window.exampleStep);
      const advance = (t, op="jobs", action) => page.evaluate(([t,op,action]) =>
        window.exampleStep(t,op,{key:"example0",action}), [t,op,action]);
      const [initial, count] = await advance(0);
      assert.equal(initial,"waiting");
      if (mode !== "complete") {
        await advance(5,"change",mode);
        assert.deepEqual(await advance(80), [mode === "pause" ? "paused" : "cancelled", count]);
        continue;
      }
      assert.deepEqual(await advance(26),["queued",count]);
      assert.deepEqual(await advance(37,"receipt"),["queued",count]);
      assert.deepEqual(await advance(38),["seen",count]);
      assert.deepEqual(await advance(50),["completed",count+2]);
      assert.deepEqual(await advance(95,"receipt"),["completed",count+2]);
    }
    console.log("PASS simulated interruption, queue, started, single reply, pause and cancel");
    await page.goto(pathToFileURL(html).href);
    await page.locator("#to-activity[aria-current=page]").waitFor();
    await page.locator(".continuityJob").click();
    await page.locator("#to-jobs[aria-current=page]").waitFor();
    await page.locator(".brand[aria-label]").click();
    await page.locator(".bridgePrompt").waitFor();
    assert.match(await page.locator(".bridgePrompt").innerText(), /未安装/);
    assert.equal((await calls("bridgePrepare")).length,0);
    await button("配置 Bridge 插件").click();
    await page.locator(".bridgeGuide details[open]").waitFor();
    await button("打开插件文件夹").click();
    assert.equal((await calls("bridgeFolder")).length,1);
    // Reproduce a WebView gaining focus between pointerdown and pointerup.
    // Hold its passive read until after explicit confirmation. The read must
    // neither consume the click nor race the confirmed operation.
    const slow = path.join(work, "pending.html");
    fs.writeFileSync(slow, fs.readFileSync(html,"utf8").replace(tag, tag + `
    if (op === "bridgeInfo" && window.holdInfo) {
      window.releaseInfo = () => {
        window.holdInfo = false;
        listener({ data:{ id, value:structuredClone(respond(ns, op, data || {})) } });
      };
      return;
    }`));
    await page.goto(pathToFileURL(slow).href + "#settings");
    const prepare = button("自动准备插件");
    await prepare.waitFor();
    await page.evaluate(() => {
      window.addEventListener("pointerdown", () => {
        const now = Date.now;
        Date.now = () => now() + 2000;
        window.holdInfo = true;
        window.dispatchEvent(new Event("focus"));
        Date.now = now;
      }, { capture:true, once:true });
    });
    const box = await prepare.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => typeof window.releaseInfo === "function");
    assert(await prepare.isEnabled(), "A passive check must not swallow the first click");
    await page.mouse.up();
    await button("确认准备").click();
    assert.equal((await calls("bridgePrepare")).length, 0);
    await page.evaluate(() => window.releaseInfo());
    await button("手动安装并启用").waitFor();
    assert.deepEqual(await calls("bridgePrepare"), [{confirmed:true}]);
    assert.equal((await calls("bridgeEnable")).length, 0);
    console.log("PASS first click during focus refresh and one serialized action");
    for (const width of [1224, 390]) {
      await page.setViewportSize({width, height:800});
      await page.goto(pathToFileURL(html).href + "?plugin=" + width + "#settings");
      const panel=page.locator(".bridgeGuide");
      await button("自动准备插件").click();
      await page.keyboard.press("Escape");
      assert.equal((await calls("bridgePrepare")).length,0);
      await button("自动准备插件").click();
      await button("确认准备").click();
      await button("手动安装并启用").waitFor();
      assert.deepEqual(await calls("bridgePrepare"),[{confirmed:true}]);
      assert.equal((await calls("bridgeEnable")).length,0);
      assert.match(await panel.innerText(), /待手动启用/);
      await button("手动安装并启用").click();
      await page.keyboard.press("Escape");
      assert.equal((await calls("bridgeEnable")).length,0);
      await button("手动安装并启用").click();
      await button("确认安装并启用").click();
      await panel.getByText("自检通过", {exact:true}).waitFor();
      assert.deepEqual(await calls("bridgeEnable"),[{confirmed:true}]);
      assert(!(await panel.evaluate(el=>el.scrollWidth > el.clientWidth + 1)));
      await panel.getByRole("button", {name:"重新检测"}).click();
      assert.equal((await calls("bridgeCheck")).length,1);
      assert.equal((await calls("send")).length,0);
    }
    assert.equal((await calls("configure")).length,0);
    for(const [width,height] of [[1224,800],[690,480],[390,844]]){
      await page.setViewportSize({width,height});
      await page.goto(pathToFileURL(html).href + "?width=" + width + "#setup");
      const guide = page.locator(".keduGuide");
      await guide.waitFor();
      const generate = button("生成单会话草稿");
      assert(await generate.isDisabled());
      await button("选择已有会话").click();
      await page.locator(".master .entry").first().click();
      await generate.click();
      assert.equal((await calls("configure")).length,0);
      assert.equal((await calls("review")).length,0);
      await button("核对并保存").click();
      const dialog = page.locator("dialog[open]");
      await dialog.waitFor();
      const details = await dialog.innerText();
      assert.match(details, /仅此会话/);
      assert.match(details, /其他会话不自动续跑/);
      assert.match(details, /额度恢复/);
      assert.doesNotMatch(details, /全局自动续跑|总开关已关闭/);
      assert.equal(details.split(Object.keys((await calls("review"))[0].overrides)[0]).length,2);
      assert.equal((await calls("configure")).length,0);
      await page.keyboard.press("Escape");
      await dialog.waitFor({state:"hidden"});
      assert.equal((await calls("configure")).length,0);
      await button("核对并保存").click();
      await button("确认保存").click();
      await dialog.waitFor({state:"hidden"});
      const configs = await calls("configure");
      assert.equal(configs.length,1);
      assert.equal(Object.keys(configs[0].overrides).length,1);
      assert(!configs[0].quota && !configs[0].network && configs[0].enabled);
      if(width===1224) {
        const env={...process.env};
        for(const k of ["CODEX_THREAD_ID","CODEX_TURN_ID","CODEX_BRIDGE_TOKEN","OPENAI_API_KEY"])delete env[k];
        console.log(execFileSync("python",["-I","-B","-X","utf8",path.join(__dirname,"first_run.py")],
          {input:JSON.stringify(configs[0]), encoding:"utf8", windowsHide:true,env}).trim());
      }
      await page.locator("#tour select").evaluate(e=>{e.value="activity";e.dispatchEvent(new Event("change",{bubbles:true}));});
      await page.locator(".continuity .feature").waitFor();
      assert.match(await page.locator(".continuity .feature").innerText(), /仅「把采访剪成一分钟短片」/);
      assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)));
      for (const op of ["send","dmSend","save","adopt"]) assert.equal((await calls(op)).length,0);
    }
    await page.setViewportSize({width:1200,height:820});
    await page.goto(pathToFileURL(html).href + "?scope=all#setup");
    await button("全部符合条件的主会话").click();
    await page.locator(".keduGuide .toggle").nth(1).click();
    await button("生成全局草稿").click();
    await button("核对并保存").click();
    await button("确认保存").click();
    await page.locator("dialog[open]").waitFor({state:"hidden"});
    const [global] = await calls("configure");
    assert(global.enabled && global.quota && global.network && !Object.keys(global.overrides).length);
    assert.deepEqual(errors,[]);
    assert.deepEqual(connections,[]);
    console.log("PASS landing, settings, guide, non-destructive draft and confirmation, narrow, desktop and global, no network");
  } finally {
    await browser.close();
    fs.rmSync(work,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err); process.exitCode=1;});
