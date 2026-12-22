const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const { chromium } = require("playwright");
const { url, isolate } = require("./origin.cjs");
module.exports = async function (work, timed = false) {
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--disable-background-networking"],
  });
  try {
    const p = await browser.newPage({
        locale: "zh-CN",
        serviceWorkers: "block",
        viewport: { width: 1224, height: 789 },
      }),
      errors = [];
    p.on("pageerror", (e) => {
      console.log("JS", e.message);
      errors.push(e.message);
    });
    p.on("console", (e) => {
      if (e.type() === "error") {
        console.log(e.text());
        errors.push(e.text());
      }
    });
    p.setDefaultTimeout(20000);
    await isolate(p.context());
    // Use a fixed local afternoon with enough history on both sides of the
    // chart. Daylight fixtures otherwise fail for the first hour after midnight.
    if (timed)
      await p.clock.install({
        time:
          typeof timed === "string"
            ? new Date(timed)
            : new Date(2026, 11, 21, 19, 48, 15),
      });
    fs.mkdirSync(path.resolve(".build/screens"), { recursive: true });
    if (!work.emptyBenchmarks)
      await p.addInitScript(
        (values) =>
          localStorage.setItem(
            "kedu.localBenchmark.v1",
            JSON.stringify(values),
          ),
        require("./benchmark-sample.cjs").values,
      );
    await p.addInitScript({ path: "tests/mock.js" });
    await p.goto(url);
    const wait = (n = 120) => p.waitForTimeout(n),
      go = async (k) => {
        await p.locator("#to-" + k).click();
        await wait();
      },
      shot = async (name) => {
        await wait();
        const dir = path.resolve(".build/screens");
        fs.mkdirSync(dir, { recursive: true });
        await p.screenshot({ path: path.join(dir, name + ".png") });
      };
    await p.waitForSelector(".nextRow");
    await work({ p, assert, go, wait, shot });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
};
