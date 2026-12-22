// Deterministic, offline receipt fixtures, never included in the installed workbench.
module.exports = async (p, wait) => {
  await p.evaluate(() => {
    const { quota, usage, rules } = state,
      at = Math.floor(Date.now() / 1000);
    quota.plan = "prolite";
    quota.active = ["week"];
    quota.week.left = 87;
    quota.week.reset = at + 490000;
    quota.short = { left: null, reset: null, state: "absent" };
    rules.minWeek = 5;
    Object.assign(usage.week, {
      rate: 3.01,
      state: "depletes",
      weak: true,
      eta: at + 104000,
      fitSeconds: 12200,
      points: [
        [at - 13100, 98],
        [at - 4900, 92],
        [at, 87],
      ],
    });
    if (window.previewOnly) {
      quota.week.left = 75;
      usage.week.points = [
        [at - 13100, 86],
        [at - 4900, 80],
        [at, 75],
      ];
      usage.week.eta = at + Math.round((75 * 3600) / usage.week.rate);
    }
    const meta = {},
      events = [],
      http = [];
    const list = state.items.slice(0, 8).map((t) => t.name);
    const ids = list.map((title, i) => {
      const id = "f0000000-0000-4000-9000-" + String(i).padStart(12, "0");
      meta[id] = [title, i === 5 ? "custom" : "openai", "gpt-6.3-astra", false];
      return id;
    });
    function add(j, ago, scale = 1) {
      const i = Math.floor(
        (133200 + (105000 * (1 + Math.sin(j * 0.3))) / 2) * scale,
      );
      const id = ids[(j * 13 + Math.floor(j / 5)) % 6],
        m = j % 13 === 8 ? "gpt-6.2-sol" : "gpt-6.3-astra";
      const hit = Math.floor(
        i * (0.967 + 0.031 * (0.5 + 0.5 * Math.cos(j * 0.4))),
      );
      const o = Math.floor(488 + 441 * Math.sin(j * 0.51));
      events.push([
        at - ago,
        id,
        m,
        i,
        hit,
        o,
        0,
        "high",
        true,
        0,
        j % 17 ? [null, quota.week.reset, ""] : null,
      ]);
      if (j % 4 === 0)
        http.push([
          at - ago,
          id,
          m,
          j % 79 === 0 ? 502 : 200,
          485 + j * 2,
          "local",
          j,
        ]);
    }
    let seq = 8153;
    const random = () => {
      seq = (seq * 48271) % 2147483647;
      return seq / 2147483647;
    };
    for (
      let i = 0, t = 2;
      i < 220 && t < 960;
      i++,
        t += Math.max(
          1,
          Math.floor((4 + random() * 14) * (1 + 0.64 * Math.sin(t / 47))),
        )
    )
      add(i, t, 0.75 + 0.34 * random());
    let j = 200;
    for (const [b, n] of [
      [1, 31],
      [2, 122],
      [3, 190],
      [4, 87],
      [5, 132],
      [6, 72],
      [7, 32],
      [8, 95],
      [9, 74],
      [10, 55],
      [11, 28],
      [12, 2],
    ])
      for (let i = 0; i < n; i++)
        add(j++, 960 + (b - 1) * 1680 + Math.floor((1680 * (i + 1)) / n));
    window.testLedger = {
      at,
      events,
      meta,
      http,
      scope: "1",
      profile: "fake1",
      skipped: 0,
      forks: 0,
    };
  });
  await p.clock.fastForward(16200);
  await wait(560);
};
