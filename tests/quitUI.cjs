// Exercise the real shell navigation handler against an isolated WebView transport.
const run = require("./harness.cjs");
run(async ({p, assert, wait, shot}) => {
  await p.evaluate(() => {
    window.exitCalls = [];
    const host = window.chrome.webview;
    const post = host.postMessage.bind(host);
    host.postMessage = msg => {
      if (msg === "exit") window.exitCalls.push(msg);
      return post(msg);
    };
    window.hostNav("hide");
    window.hostNav("restore");
    window.hostNav("quit");
  });
  const title = p.getByText("退出工作台？", {exact:true});
  await title.waitFor();
  await p.getByRole("button", {name:"取消",exact:true}).focus();
  await shot("tray-quit");
  await p.locator("dialog[open]").screenshot({path:".build/screens/quit-confirm.png"});
  await p.keyboard.press("Escape");
  await title.waitFor({state:"hidden"});
  assert.deepEqual(await p.evaluate(()=>window.exitCalls), []);
  await p.evaluate(()=>window.hostNav("quit"));
  await title.waitFor();
  await p.getByRole("button", {name:"退出工作台",exact:true}).last().click();
  await wait();
  assert.deepEqual(await p.evaluate(()=>window.exitCalls), ["exit"]);
  console.log("PASS tray restore, quit, cancel, then one confirmed exit.");
},true).catch(e=>{console.error(e);process.exitCode=1;});
