// Exercise the reviewed Pages tree without a listener, user profile or API calls.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const dir = path.resolve(process.argv[2]);
const base = "https://kedu.invalid/kedu-desktop/";
const mirrors = ["https://pan.quark.cn/s/438b7b6ae429", "https://pan.quark.cn/s/a70eed7bc798"];
const files = ["Windows-x64.zip", "Source.zip"];
const origin =
  "https://github.com/misaka16180/kedu-desktop/releases/download/v8.9.0-rc.5/ChatContinue-8.9.0-rc.5-";
const errors = [];
function watch(p) {
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 140));
  });
}
async function setup(browser, width = 1366, color = "dark", store = true) {
  const ctx = await browser.newContext({
    viewport: { width, height: 840 },
    locale: "zh-CN",
    colorScheme: color,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  await ctx.route("**/*", (r) => {
    const addr = new URL(r.request().url());
    const name = addr.pathname.split("/").pop() || "index.html";
    if (
      !addr.href.startsWith(base) ||
      !/^[\w.-]+\.(html|js|css|svg|png)$/.test(name) ||
      !fs.existsSync(path.join(dir, name))
    ) {
      errors.push("Unexpected network request: " + addr.origin);
      return r.abort();
    }
    return r.fulfill({ path: path.join(dir, name) });
  });
  if (!store)
    await ctx.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
  ctx.on("page", watch);
  return ctx;
}
async function themed(where, color) {
  await where.locator('html[data-theme="' + color + '"]').waitFor({ state: "attached" });
}
async function fits(p, label) {
  const report = await p.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("document");
    const controls = [
      ...document.querySelectorAll(
        "#kedu-scenario, #kedu-scenario ol, #kedu-scenario .controls, .firstSteps, .mode, .bar, .actions, .kd-question, .choices article, .plugin-row, .plugin-links, .btn, .choice-actions, .preview, .big, .guide-bar, #tour, #pager, .sources, .intro, .speed, .tray-stage, .tray-how, .tray-strip, .tray-context, .tray-confirm, .tray-window, .tray-how button, .tray-screen, .how-list, .build-route, [data-verify], .verify-picker, [data-verify] details code, .shot-pane.fit",
      ),
    ];
    for (const item of controls) {
      if (item.getBoundingClientRect().width && item.scrollWidth > item.clientWidth + 2)
        bad.push(item.className || item.id);
    }
    return bad;
  });
  assert.deepEqual(report, [], label + " overflows: " + report);
}
async function choose(p, mode) {
  if (!(await p.locator(".kd-question").isVisible())) await p.locator("[data-palette]").click();
  await p.locator('[data-choice="' + mode + '"]').click();
  await p.locator(".kd-question").waitFor({ state: "hidden" });
}
async function centered(p, selector) {
  const popup = p.locator(selector + ":modal");
  await popup.waitFor();
  const result = await popup.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return {
      aligned:
        Math.abs(box.left + box.width / 2 - document.documentElement.clientWidth / 2) < 2 &&
        Math.abs(box.top + box.height / 2 - innerHeight / 2) < 2,
      inside:
        box.left >= 0 &&
        box.right <= innerWidth + 1 &&
        box.top >= 0 &&
        box.bottom <= innerHeight + 1 &&
        el.scrollWidth <= el.clientWidth + 1,
      focused: el.contains(document.activeElement),
    };
  });
  assert.deepEqual(result, { aligned: true, inside: true, focused: true }, selector);
  assert.equal(await p.locator("dialog:modal").count(), 1);
}
async function checkNote(p, variants = [0, 1]) {
  await centered(p, "#kd-support");
  const note = p.locator("#kd-support");
  assert.equal(await note.locator("#kd-letter").innerText(), "作者有话说");
  assert.match(await note.locator("#kd-reward").innerText(), /转存.*可能.*约 0\.3 元.*推广收益/);
  assert.match(await note.locator("#kd-signoff").innerText(), /最大动力/);
  assert.equal(await note.locator("a").count(), 2 * variants.length);
  for (const [index, key] of variants.entries()) {
    const pair = note.locator(".kd-links > div").nth(index);
    assert.equal(await pair.locator("a[rel~=sponsored]").getAttribute("href"), mirrors[key]);
    assert.equal(
      await pair.locator("a:not([rel~=sponsored])").getAttribute("href"),
      origin + files[key],
    );
    assert.match(await pair.locator("span").innerText(), key === 0 ? /免安装/ : /源码/);
  }
}
async function modalFlow(browser) {
  const ctx = await setup(browser, 1366, "light");
  try {
    const p = await ctx.newPage();
    await p.goto(base);
    await themed(p, "dark");
    await centered(p, "#site-appearance");
    assert.equal(await p.locator("#kd-theme-title").innerText(), "这个亮度合适吗？");
    await p.keyboard.press("Escape");
    await themed(p, "dark");
    assert.equal(await p.evaluate(() => localStorage.getItem("kedu.site.appearance.v1")), "dark");
    await p.reload();
    assert.equal(await p.locator("dialog:modal").count(), 0);
    await p.locator('.actions a[href="#download"]').click();
    await checkNote(p);
    await p.keyboard.press("Escape");
    await p.locator("#kd-support").waitFor({ state: "hidden" });
    assert.equal(await p.evaluate(() => localStorage.getItem("kedu.site.support.v1")), "seen");
    await p.reload();
    await p.waitForTimeout(460);
    assert.equal(await p.locator("dialog:modal").count(), 0);
    await p.locator("[data-support]").click();
    await checkNote(p);
    await p.mouse.click(8, 8);
    await p.locator("#kd-support").waitFor({ state: "hidden" });
    assert.equal(await p.evaluate(() => location.hash), "#download");
    await p.locator("[data-palette]").click();
    await p.keyboard.press("Escape");
    await p.locator("#site-appearance").waitFor({ state: "hidden" });
    await p.goto(base + "guide.html#build-1");
    await p.locator("[data-support]").click();
    await checkNote(p, [1]);
    await p.locator("#kd-support .kd-dismiss").click();
    await p.locator("#win").click();
    await p.locator("#win[aria-current=true]").waitFor();
    await p.locator("[data-support]").click();
    await checkNote(p, [0]);
    await p.keyboard.press("Escape");
    await p.goto(base + "try.html#chat");
    assert.equal(await p.locator("dialog:modal,#kd-support").count(), 0);
    console.log(
      "PASS centered welcome and author dialogs, persistent dismissal, correct archive pair per guide step",
    );
  } finally {
    await ctx.close();
  }
}
async function scrollVisit(browser) {
  const ctx = await setup(browser, 1280);
  try {
    const p = await ctx.newPage();
    await p.goto(base);
    await choose(p, "dark");
    await p.locator("#download").evaluate((el) => el.scrollIntoView());
    await p.locator("#help").evaluate((el) => el.scrollIntoView());
    await p.waitForTimeout(1010);
    assert.equal(await p.locator("dialog:modal").count(), 0);
    await p.locator("#download").evaluate((el) => el.scrollIntoView());
    await checkNote(p);
    await p.locator("#kd-support .kd-dismiss").click();
    await p.locator("#help").evaluate((el) => el.scrollIntoView());
    await p.locator("#download").evaluate((el) => el.scrollIntoView());
    await p.waitForTimeout(1010);
    assert.equal(await p.locator("dialog:modal").count(), 0);
    console.log("PASS quick scroll stays uninterrupted, reading downloads shows the letter once");
  } finally {
    await ctx.close();
  }
}
async function firstVisits(browser) {
  const ctx = await setup(browser, 390, "light");
  try {
    const p = await ctx.newPage();
    for (const [i, dest] of ["#download", "guide.html#build-1", "try.html#chat", ""].entries()) {
      if (i)
        await p.evaluate(() => {
          localStorage.clear();
          sessionStorage.clear();
        });
      await p.goto(base + dest);
      if (i === 0) await p.reload();
      await themed(p, "dark");
      await centered(p, "#site-appearance");
      if (i === 0) await p.mouse.click(5, 5);
      else if (i === 1) await p.locator("#site-appearance .kd-dismiss").click();
      else await p.locator("[data-choice=light]").click();
      await p.locator("#site-appearance").waitFor({ state: "hidden" });
      await themed(p, i < 2 ? "dark" : "light");
      await p.waitForTimeout(410);
      assert.equal(await p.locator("dialog:modal").count(), 0);
      if (i === 0) {
        await p.locator("[data-support]").click();
        await checkNote(p);
        await p.keyboard.press("Escape");
      }
      if (i === 2) {
        await p.locator("#tour button[data-palette]").click();
        await p.locator(".chooser-popup [data-choice=dark]").click();
        await themed(p, "dark");
      }
    }
    await p.goto(base + "#download");
    await checkNote(p);
    await p.keyboard.press("Escape");
    await p.goto(base + "guide.html#win-1");
    await p.waitForTimeout(410);
    assert.equal(await p.locator("dialog:modal").count(), 0);
    console.log(
      "PASS dark first paint even on a light system, backdrop, close, direct visits, no stacked asks",
    );
  } finally {
    await ctx.close();
  }
}

async function fileCheck(browser, assets) {
  const ctx = await setup(browser, 390, "light");
  try {
    const p = await ctx.newPage();
    await p.goto(base + "#verify");
    await choose(p, "light");
    const input = p.locator("#file"),
      status = p.locator("#status"),
      next = p.locator("#next-action");
    const select = async (file, state) => {
      await input.setInputFiles(file);
      await p.locator("#status[data-state=" + state + "]").waitFor();
      await fits(p, "verify " + state);
    };
    const sample = (name, bytes = "not a release file") => ({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(bytes),
    });
    await select(sample("unrecognized.zip"), "warn");
    assert.match(await status.innerText(), /不一致/);
    assert.equal(await next.getAttribute("href"), "#download");
    assert.equal(await p.locator("[data-verify] details").getAttribute("open"), null);
    await p.locator("[data-verify] summary").click();
    assert.match(await p.locator("[data-verify] code").innerText(), /^[a-f0-9]{64}$/);
    await select(sample("empty.zip", ""), "warn");
    assert(!(await p.locator("[data-verify] details").isVisible()));
    assert(!(await next.isVisible()));
    if (assets) {
      const sums = await p.evaluate(() => window.KEDU_SUMS);
      const addon = Object.keys(sums).find((name) => name.endsWith("-Bridge.zip"));
      assert.deepEqual(Object.keys(sums).sort(), ["Bridge.zip", "Source.zip", "Windows-x64.zip"].map((n) => origin.split("/").pop() + n));
      assert.equal(await input.getAttribute("accept"), ".zip,.exe,.bat");
      assert.deepEqual(await p.evaluate(() => Object.keys(window.KEDU_PARTS).sort()), ["BridgeDesk.exe", "Build-ChatContinue.bat", "ChatContinue.exe"]);
      const kit = path.resolve(assets, addon);
      const instructions = "https://github.com/misaka16180/kedu-desktop/tree/main/codex-plugin";
      await select(kit, "match");
      assert.match(await status.innerText(), /Bridge\.cmd/);
      assert.equal(await next.getAttribute("href"), instructions);
      assert.equal(await p.locator("[data-verify] code").textContent(), sums[addon]);
      await p.goto(base + "guide.html#win-2");
      await select(kit, "warn");
      assert.match(await status.innerText(), /ChatContinue Bridge 插件/);
      assert.equal(await next.getAttribute("href"), instructions);
      assert(!(await p.locator("#next").isVisible()));
      const paths = files.map((ext) =>
        path.resolve(
          assets,
          Object.keys(sums).find((name) => name.endsWith(ext)),
        ),
      );
      for (const [i, kind] of ["win", "build"].entries()) {
        await p.goto(base + "#verify");
        await select(paths[i], "match");
        assert((await status.innerText()).includes(path.basename(paths[i])));
        assert.equal(await next.getAttribute("href"), "guide.html#" + kind + "-3");
        assert.equal(
          await p.locator("[data-verify] code").textContent(),
          sums[path.basename(paths[i])],
        );
        await p.goto(base + "guide.html#" + kind + "-2");
        await select(paths[1 - i], "warn");
        assert.match(await status.innerText(), /另一种/);
        assert.equal(await next.getAttribute("href"), "#" + kind + "-1");
        assert(!(await p.locator("#next").isVisible()));
        const [pick] = await Promise.all([
          p.waitForEvent("filechooser"),
          p.locator("#retry-file").click(),
        ]);
        await pick.setFiles(paths[i]);
        await p.locator("#status[data-state=match]").waitFor();
        assert(!(await p.locator("#retry-file").isVisible()));
        assert.equal(await p.locator("#next").getAttribute("href"), "#" + kind + "-3");
        await p.locator("#next").click();
        await p.locator("#steps a[aria-current=step][href='#" + kind + "-3']").waitFor();
      }
      await p.goto(base + "#verify");
      await select(sample("file.exe", fs.readFileSync(paths[1])), "warn");
      assert.match(await status.innerText(), /扩展名不符/);
      assert(!(await next.isVisible()));
      // Hold the first read, select another valid file, then finish the old read.
      await p.evaluate(() => {
        const original = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = function () {
          File.prototype.arrayBuffer = original;
          return new Promise((resolve) => {
            window.finishRead = () => resolve(original.call(this));
          });
        };
      });
      await input.setInputFiles(paths[0]);
      await p.locator("#status[data-state=busy]").waitFor();
      await select(paths[1], "match");
      await p.evaluate(() => window.finishRead());
      await p.waitForTimeout(150);
      assert.equal(await next.getAttribute("href"), "guide.html#build-3");
      assert.equal(await p.locator("dialog:modal").count(), 0);
      assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), [
        "kedu.site.appearance.v1",
      ]);
    }
    console.log(
      "PASS local verification, wrong extension and empty files" +
        (assets ? ", plugin kit, both original ZIPs, mixed routes and late reads" : ""),
    );
  } finally {
    await ctx.close();
  }
}

async function tray(p) {
  const lab = p.locator(".tray-lab");
  const state = async (name) => {
    assert.equal(await lab.getAttribute("data-state"), name);
    assert.equal(await lab.locator(".tray-how [aria-pressed=true]").count(), 1);
    assert.equal(
      await lab.locator(".tray-more").getAttribute("aria-expanded"),
      String(["icons", "menu"].includes(name)),
    );
    assert(await p.locator(".tray-status").innerText());
  };
  const click = (target) => lab.locator(target).click();
  const icon = lab.locator(".tray-k");
  const location = p.url();
  await state("icons");
  assert.match(await p.locator("#content").innerText(), /系统托盘/);
  assert.match(await p.locator("#content .guide-tip").innerText(), /已入队的消息不受影响/);
  for (const mark of [".tray-k img", ".tray-how img"]) {
    assert.equal(await lab.locator(mark).getAttribute("src"), "mark.svg");
    assert(await lab.locator(mark).evaluate((el) => el.complete && el.naturalWidth > 0));
  }
  await click(".tray-more");
  await state("hidden");
  assert(!(await icon.isVisible()));
  assert(await lab.locator(".tray-how img").isVisible());
  await click(".tray-more");
  await icon.click();
  await state("window");
  await click(".tray-window button");
  await state("hidden");
  await click(".tray-more");
  await icon.click({ button: "right" });
  await state("menu");
  await click(".tray-context [data-tray=confirm]");
  await state("confirm");
  await click(".tray-confirm [data-tray=window]");
  await state("window");
  await click(".tray-how [data-tray=icons]");
  await icon.press("Shift+F10");
  await state("menu");
  await p.keyboard.press("Escape");
  await state("icons");
  await click(".tray-how [data-tray=menu]");
  await click(".tray-context [data-tray=confirm]");
  await click(".tray-confirm [data-tray=off]");
  await state("off");
  assert(await lab.locator(".tray-more").isDisabled());
  await click(".tray-end button");
  await state("icons");
  assert.equal(p.url(), location);
  await p
    .locator("#content details")
    .filter({ has: p.locator(".zoom") })
    .locator("summary")
    .click();
  assert(await p.locator(".zoom").isVisible());
}

async function desktop(browser) {
  const ctx = await setup(browser);
  try {
    const p = await ctx.newPage();
    await p.goto(base);
    const frame = p.frameLocator("#screen iframe");
    await themed(p, "dark");
    await centered(p, "#site-appearance");
    await choose(p, "dark");
    await p.emulateMedia({ colorScheme: "light" });
    await themed(p, "dark");
    await choose(p, "system");
    await themed(p, "light");
    await p.emulateMedia({ colorScheme: "dark" });
    await themed(p, "dark");
    assert.equal(await p.locator('a[href*="Interactive.html"]').count(), 0);
    assert.equal(await p.locator(".actions .primary").getAttribute("href"), "try.html");
    assert.equal(await p.locator(".hero .actions .outline").getAttribute("href"), "#download");
    assert.equal(await p.locator("#download article").count(), 2);
    const plugin = p.locator("#download .plugin-links a");
    assert.equal(await plugin.first().getAttribute("href"), "guide.html#bridge-1");
    assert.equal(await plugin.last().getAttribute("href"), origin + "Bridge.zip");
    for (const [i, reference] of mirrors.entries()) {
      const card = p.locator("#download article").nth(i);
      assert.equal(await card.locator("a.primary").getAttribute("href"), origin + files[i]);
      assert.equal(await card.locator('a[rel~="sponsored"]').getAttribute("href"), reference);
    }
    assert.match(await p.locator("#disclosure").innerText(), /可能获得推广收益/);
    const hero = p.locator("#kedu-scenario");
    await hero.locator("[data-play]").click();
    await hero.getByText("已入队，等待启动",{exact:true}).waitFor();
    await hero.getByText("新轮次已开始",{exact:true}).waitFor();
    await hero.getByText("网络中断",{exact:true}).click();
    await hero.getByText(/90 秒/).waitFor();
    await hero.locator("[data-play]").click();
    await hero.getByText("额度不足",{exact:true}).click();
    assert.equal(await hero.locator("[role=status]").innerText(),"等待额度恢复");
    assert.match(await p.locator("#balance").innerText(), /31%/);
    await p.locator("#rate").press("End");
    assert.match(await p.locator("#result").innerText(), /57 分钟/);
    await p.locator("#rate").press("Home");
    assert.match(await p.locator("#balance").innerText(), /60%/);
    await p.emulateMedia({ colorScheme: "light" });
    await themed(p, "light");
    await choose(p, "dark");
    await p.reload();
    await themed(p, "dark");
    assert(!(await p.locator(".kd-question").isVisible()));
    await p.locator('#navigation a[href="#try"]').click();
    await frame.locator("#root .app").waitFor();
    await themed(frame, "dark");
    assert(!(await frame.locator(".kd-question").isVisible()));
    console.log("PASS downloads, forecast, system appearance and reload");
    for (const tab of ["activity", "auto", "jobs", "agents", "access", "plan", "home", "chat"]) {
      await p.locator('[data-key="' + tab + '"]').click();
      await frame.locator("#to-" + tab + '[aria-current="page"]').waitFor({ state: "attached" });
    }
    const draft = frame.locator(".composeBox textarea");
    await draft.fill("未发送的演示草稿");
    await choose(p, "light");
    await themed(frame, "light");
    await frame.locator('.railEnd [aria-label="深色模式"]').waitFor({ state: "attached" });
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await p.locator("#expand").click();
    assert(await p.locator("#stage.wide").isVisible());
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await draft.press("Escape");
    await p.locator("#stage.wide").waitFor({ state: "hidden" });
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await frame.locator('.railEnd [aria-label="深色模式"]').click();
    await themed(p, "dark");
    assert.equal(await draft.inputValue(), "未发送的演示草稿");
    await p.locator("#restart").click();
    await frame.locator('#to-activity[aria-current="page"]').waitFor({ state: "attached" });
    console.log("PASS eight demo entries, non-destructive expansion, two-way appearance and reset");
    const q = await ctx.newPage();
    await q.goto(base + "try.html#chat");
    await themed(q, "dark");
    await q.locator(".composeBox textarea").fill("仅测试外观");
    await choose(q, "light");
    await themed(p, "light");
    await themed(frame, "light");
    assert.equal(await q.locator(".composeBox textarea").inputValue(), "仅测试外观");
    assert.equal(await q.locator("#tour .download").getAttribute("href"), "./#download");
    await choose(q, "system");
    await q.emulateMedia({ colorScheme: "light" });
    await themed(q, "light");
    await q.emulateMedia({ colorScheme: "dark" });
    await themed(q, "dark");
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), [
      "kedu.site.appearance.v1",
    ]);
    // The author popup appears on the first explicit visit to a download step.
    await q.goto(base + "#download");
    await checkNote(q);
    await q.keyboard.press("Escape");
    await q.goto(base + "guide.html#build-1");
    assert(!(await q.locator(".kd-question").isVisible()));
    await choose(q, "light");
    await themed(q, "light");
    for (const [mode, count] of [["resume",5],["bridge",3]]) {
      await q.locator("#" + mode).click();
      for (let step=1;step<=count;step++) {
        if(step>1)await q.locator("#next").click();
        await q.locator("#steps a[aria-current=step][href='#"+mode+"-"+step+"']").waitFor();
        await fits(q,"guide " + mode + step);
        if (mode === "bridge") {
          const img = q.locator("#content img").first();
          await img.waitFor();
          assert.equal(await img.evaluate(async el => {
            await el.decode();
            return el.naturalWidth === +el.getAttribute("width") && el.naturalHeight === +el.getAttribute("height");
          }), true);
        }
        assert.equal(await q.locator("#content").innerText().then(t=>t.includes("undefined")), false);
      }
    }
    for (const [i, kind] of ["win", "build"].entries()) {
      await q.locator("#" + kind).click();
      await q.locator("#steps a[aria-current=step][href='#" + kind + "-1']").waitFor();
      assert.equal(await q.locator(".sources .mirror").getAttribute("href"), mirrors[i]);
      assert.equal(
        await q.locator(".sources a:first-child").getAttribute("href"),
        origin + files[i],
      );
      assert.match(await q.locator("#funding").innerText(), /可能获得推广收益/);
      for (let step = 1; step <= 5; step++) {
        if (step > 1) await q.locator("#next").click();
        await q.locator("#steps a[aria-current=step][href='#" + kind + "-" + step + "']").waitFor();
        await fits(q, "guide " + kind + step);
        if (step === 2) {
          await q.locator('[data-verify="' + kind + '"] #file').waitFor({ state: "attached" });
          await q
            .locator("#content details")
            .filter({ has: q.locator(".zoom") })
            .locator("summary")
            .click();
        }
        if (step === 5) await tray(q);
        if (await q.locator(".zoom").count()) {
          await q.locator(".zoom").first().click();
          await q.locator("#guide-shot[open]").waitFor();
          await q.locator("#large").evaluate((img) => img.decode());
          const resize = q.locator("#guide-shot button[aria-controls=large]");
          const overflow = await q
            .locator(".shot-pane")
            .evaluate(
              (pane) =>
                pane.scrollHeight > pane.clientHeight || pane.scrollWidth > pane.clientWidth,
            );
          await resize.waitFor({ state: overflow ? "visible" : "hidden" });
          if (overflow) {
            await resize.click();
            assert(await q.locator(".shot-pane.fit").isVisible());
            assert(
              await q
                .locator(".shot-pane.fit")
                .evaluate(
                  (pane) =>
                    pane.scrollWidth <= pane.clientWidth && pane.scrollHeight <= pane.clientHeight,
                ),
            );
          }
          assert(
            await q
              .locator(".shot-pane")
              .evaluate((pane) => pane.clientHeight <= pane.querySelector("img").offsetHeight + 2),
          );
          await q.keyboard.press("Escape");
          await q.locator("dialog[open]").waitFor({ state: "hidden" });
        }
      }
    }
    console.log(
      "PASS standalone app, both guide paths with mouse and keyboard tray practice and zoom",
    );
  } finally {
    await ctx.close();
  }
}
async function screens(browser) {
  const ctx = await setup(browser, 390, "light");
  try {
    const p = await ctx.newPage();
    for (const dest of ["", "guide.html#win-1", "try.html#chat"]) {
      if (dest) await p.evaluate(() => localStorage.clear());
      await p.goto(base + dest);
      await centered(p, "#site-appearance");
      if (dest.startsWith("try")) await p.locator(".composeBox").waitFor({ state: "attached" });
      for (const w of [
        320, 360, 390, 430, 620, 730, 731, 768, 810, 860, 861, 940, 941, 1024, 1140, 1141, 1200,
        1366, 1440, 1920,
      ]) {
        await p.setViewportSize({ width: w, height: 840 });
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        await fits(p, w + " " + dest);
        await centered(p, "#site-appearance");
      }
    }
    await p.setViewportSize({ width: 390, height: 840 });
    await p.goto(base);
    await choose(p, "light");
    await p.locator("#nav-toggle").click();
    await p.locator('#navigation a[href="#download"]').click();
    assert(!(await p.locator("#navigation").isVisible()));
    await checkNote(p);
    await p.keyboard.press("Escape");
    await p.locator("[data-palette]").click();
    await p.locator(".chooser-popup [data-choice=dark]").click();
    await themed(p, "dark");
    await p.goto(base + "guide.html#build-1");
    await themed(p, "dark");
    await p.locator(".sources .mirror").waitFor();
    await fits(p, "mobile guide");
    await p.locator("#steps a:last-child").click();
    await p.locator(".tray-lab").waitFor();
    for (const width of [320, 390, 620, 731, 850, 851, 940, 1024, 1366]) {
      await p.setViewportSize({ width, height: 740 });
      await fits(p, "tray icons " + width);
      await p.locator(".tray-how button[data-tray=menu]").click();
      await fits(p, "tray menu " + width);
      await p.locator(".tray-context button[data-tray=confirm]").click();
      await fits(p, "tray confirm " + width);
      await p.keyboard.press("Escape");
      await p.locator(".tray-window").waitFor();
      await p.locator(".tray-how button[data-tray=icons]").click();
    }
    console.log("PASS home, guide and online demo at 20 viewport widths, mobile navigation");
  } finally {
    await ctx.close();
  }
}
async function privateMode(browser) {
  const ctx = await setup(browser, 1100, "dark", false);
  try {
    const p = await ctx.newPage();
    await p.goto(base);
    await choose(p, "light");
    await themed(p, "light");
    await p.locator("#screen").scrollIntoViewIfNeeded();
    const frame = p.frameLocator("iframe");
    await frame.locator("#root .app").waitFor();
    await themed(frame, "light");
    await p.goto(base + "try.html");
    await p.locator("#root .app").waitFor();
    assert.equal(await p.locator("dialog:modal").count(), 0);
    await themed(p, "light");
    console.log("PASS blocked localStorage, no user data or host access required");
  } finally {
    await ctx.close();
  }
}
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const results = await Promise.allSettled([
      desktop(browser),
      screens(browser),
      privateMode(browser),
      modalFlow(browser),
      scrollVisit(browser),
      firstVisits(browser),
      fileCheck(browser, process.argv[3]),
    ]);
    const failed = results.filter((n) => n.status === "rejected");
    for (const r of failed) console.error(r.reason);
    assert.deepEqual(errors, []);
    assert.equal(failed.length, 0);
    console.log("PASS no external requests, JavaScript errors, or browser errors");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
