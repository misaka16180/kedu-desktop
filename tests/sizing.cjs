require("./harness.cjs")(async ({ p, go, assert, wait, shot }) => {
  const sizes = [
    [1224, 789],
    [1920, 1000],
    [1100, 640],
    [1000, 580],
    [880, 470],
    [820, 600],
    [680, 445],
    [544, 350],
    [480, 339],
  ];
  let cases = 0,
    issues = [];
  async function check(label) {
    await wait(32);
    const bugs = await p.evaluate(() => {
      const err = [];
      for (const el of document.querySelectorAll(
        ".workspace,.list,.inspector,.master,.detailScroll,.footer,.masterTop,.scroll,.tabs,button:not(.entry),.row,.paper,.roomHead,.toggle,dialog[open]",
      )) {
        if (!el.offsetWidth) continue;
        if (el.scrollWidth - el.clientWidth > 3)
          err.push([el.className, el.scrollWidth - el.clientWidth]);
      }
      for (const el of document.querySelectorAll(
        ".btn,.navrow button,.entry,.tabs button,.globalEntry",
      )) {
        if (!el.offsetWidth) continue;
        const r = el.getBoundingClientRect();
        for (const child of el.children)
          if (
            child.getClientRects().length &&
            child.getBoundingClientRect().width > 0
          ) {
            const b = child.getBoundingClientRect();
            if (b.x < r.x - 2 || b.right > r.right + 2)
              err.push([
                "child",
                el.className,
                child.tagName,
                el.clientWidth,
                el.innerText.slice(0, 10),
              ]);
          }
      }
      if (document.querySelector(".master")?.offsetWidth) {
        const list = document.querySelector(".list");
        if (list.clientHeight < 42) err.push(["tiny-list", list.clientHeight]);
        const last = list.querySelector(".entry:last-of-type");
        list.scrollTop = list.scrollHeight;
        if (
          last &&
          last.getBoundingClientRect().bottom >
            list.getBoundingClientRect().bottom + 2
        )
          err.push("cannot reach last");
        list.scrollTop = 0;
      }
      for (const el of document.querySelectorAll(
        ".inspector>.footer,.masterFoot",
      )) {
        if (
          el.offsetWidth &&
          el.getBoundingClientRect().bottom > innerHeight + 1
        )
          err.push("footer outside");
      }
      return err;
    });
    if (bugs.length) issues.push([label, bugs.slice(0, 4)]);
    cases++;
  }
  for (const route of [
    "home","realtime","hours","models","requests","sessions","activity",
    "auto",
    "plan",
    "jobs",
    "chat",
    "agents",
    "access",
    "usage",
    "settings",
  ]) {
    await p.setViewportSize({ width: 1224, height: 789 });
    await go(route);
    const detail = ["auto", "chat", "jobs", "agents", "plan"].includes(route);
    if (detail) {
      const list = p.locator(".list").first();
      await list.hover();
      await p.mouse.wheel(0, 9000);
      await wait(100);
      assert(await list.evaluate((e) => e.scrollTop > 0));
      await list.locator(".entry").last().click();
      if (route === "plan") await p.locator(".masterFoot .btn").click();
      await wait(140);
    }
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await check(route + " " + width);
    }
    if (detail) {
      await p.locator(".back").first().click();
      await check(route + "-master 480");
    }
  }
  console.log(
    cases,
    "layouts",
    issues.length,
    "failed",
    JSON.stringify(issues.slice(0, 18)),
  );
  assert.equal(issues.length, 0);
});
