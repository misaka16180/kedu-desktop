// Synthetic profile only. Same-week upgrades are tested with and without
// explicit per-receipt plan labels. None of these values are live readings.
const week = 604800,
  model = "gpt-6.3-astra";
const at = 1797918254;
function scenario({
  kind = "upgrade",
  t = at,
  explicit = false,
  onlyOld = false,
} = {}) {
  const rollover = kind === "week",
    dual = kind === "plus",
    returning = kind === "return";
  const w = rollover ? t - 90 : t + 220000,
    current = rollover ? w + week : w;
  const short = dual ? t + 3600 : null;
  const a = dual ? "plus" : "prolite",
    b = rollover ? "prolite" : "pro",
    last = returning ? a : b;
  const periods = [],
    events = [],
    meta = {
      s0: ["建筑材质与灯光调整", "custom", model],
      s1: ["工作台图表设计", "custom", model],
      s2: ["新片素材整理", "custom", model],
      s3: ["更新项目索引", "custom", model],
      gap: ["边界未确认的一笔", "custom", model],
    };
  const add = (time, id, s, r, p, l, left, signal = explicit) =>
    events.push([
      time,
      id,
      model,
      204000,
      203000,
      206,
      0,
      "high",
      true,
      0,
      [s, r, signal ? p : "", l, left],
    ]);
  function phase(from, to, s, r, plan, n, firstLeft, every, ids) {
    periods.push({ short: s, week: r, plan, first: t + from, last: t + to });
    for (let j = 0; j < n; j++)
      add(
        t + from + Math.floor(((to - from) * j) / (n - 1)),
        ids[j % ids.length],
        s,
        r,
        plan,
        s ? 42 - Math.floor(j / 3) : null,
        firstLeft - Math.floor(j / every),
      );
  }
  // Per 1% about 40 / 80 generations for Pro 100 / 200 respectively.
  // The ratio falls inside the range of the estimator and isn't a tier rule.
  if (rollover) {
    phase(-4600, -95, null, w, a, 201, 10, 40, ["s0", "s1", "s0"]);
    if (!onlyOld) phase(-88, 0, null, current, last, 5, 100, 40, ["s2", "s3"]);
    else
      periods.push({
        short: null,
        week: current,
        plan: last,
        first: t - 88,
        last: t,
      });
  } else {
    phase(
      -13000,
      -7400,
      short,
      w,
      a,
      dual ? 21 : 201,
      dual ? 90 : 43,
      dual ? 10 : 40,
      ["s0", "s0", "s1"],
    );
    if (!dual) add(t - 7200, "gap", null, w, "", null, 38, false);
    phase(-6900, returning ? -1800 : 0, null, current, b, 321, 72, 80, [
      "s2",
      "s3",
      "s2",
    ]);
    if (returning) phase(-1600, 0, null, current, last, 18, 32, 40, ["s3"]);
  }
  const q = {
    at: t,
    plan: last,
    allowed: true,
    blocked: false,
    active: ["week"],
    short: { left: null, reset: null, state: "absent" },
    week: { left: rollover ? 100 : returning ? 32 : 68, reset: current },
    planPeriods: periods,
  };
  return {
    q,
    ledger: {
      at: t,
      events: events.reverse(),
      meta,
      scope: "1",
      profile: "fixture87-" + kind,
      http: [],
      forks: 0,
      skipped: 0,
    },
  };
}
module.exports = { scenario, at, model, week };
