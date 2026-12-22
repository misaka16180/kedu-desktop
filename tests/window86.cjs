// A synthetic 24-hour history with a plan transition and some unpriced rows.
// It carries no local identifiers, message bodies or data from real accounts.
module.exports = function makeWindow(at) {
  const model = "gpt-6.3-astra",
    reset = at + 425550;
  const q = {
    at,
    plan: "prolite",
    allowed: true,
    blocked: false,
    active: ["week"],
    short: { left: null, reset: null, state: "absent" },
    week: { left: 53, reset },
  };
  const titles = [
    "建筑模型与材质修整",
    "工作台图表设计",
    "服务配置核对",
    "工牌版式调整",
    "整理项目索引",
    "短片配乐",
  ];
  const meta = {},
    events = [];
  for (let j = 0; j < 6; j++) meta["s" + j] = [titles[j], "custom", model];
  function put(t, m, id, limits, i = 204000, c = 203000, o = 206) {
    events.push([t, "s" + id, m, i, c, o, 0, "high", true, 0, limits]);
  }
  for (let j = 0; j < 90; j++) {
    const t = at - 83270 + j * 31;
    put(t, model, 3, [
      at - 74950,
      reset + 9,
      "",
      46 - Math.floor(j / 3),
      69 - Math.floor(j / 7),
    ]);
  }
  for (let j = 0; j < 12; j++)
    put(at - 77800 + j * 13, "ccs-ext/" + model, 4, null);
  for (let j = 0; j < 4764; j++) {
    const t = at - 76600 + Math.floor((j * 76600) / 4763);
    const missing = j >= 302 && j < 398;
    const id = [0, 0, 1, 0, 2, 3, 0, 5, 1, 3, 2, 0, 4, 0, 0, 1, 2][j % 17];
    const left = 95 - Math.floor(j / 113);
    put(t, missing ? "" : model, id, [
      null,
      reset + (j % 39),
      j < 2050 ? "" : "prolite",
      null,
      left,
    ]);
  }
  events.reverse();
  return {
    q,
    ledger: {
      at,
      events,
      meta,
      scope: "1",
      profile: "test86",
      http: [],
      forks: 0,
      skipped: 1,
    },
  };
};
