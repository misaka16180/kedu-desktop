require("./benchmark-sample.cjs").seedNode();
const assert = require("node:assert/strict");
const b = require("esbuild").buildSync({
  stdin: {
    contents:
      'export * from "./src/shares";export * from "./src/valuation";export * from "./src/outlook";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "cjs",
  write: false,
});
const mod = { exports: {} };
new Function("module", "exports", b.outputFiles[0].text)(mod, mod.exports);
const {
  attachShares,
  rollup,
  valueRow,
  subscription,
  auditPortion,
  shareLine,
  scopedValue,
  outlook,
  tracking,
  tier,
} = mod.exports;
const { scenario, at, model, week } = require("./scenario87.cjs");
const close = (a, b) => assert(Math.abs(a - b) < 1e-6, [a, b]);
function run({ q, ledger }) {
  const sub = {
    ...subscription(q, 1600, 8),
    fees: { prolite: 91, plus: 17 },
    findPeriod: tracking(q.planPeriods, ledger.events, ledger.meta),
  };
  const events = attachShares(
    ledger.events.map((e) =>
      Object.assign(e.slice(), { bill: valueRow(e, ledger.meta, sub) }),
    ),
    q,
  );
  const active = events.filter((e) => e.bill.portion?.week?.cycle?.current);
  const past = events.filter((e) => e.bill.portion?.week?.cycle?.past);
  const stats = rollup(events);
  const trend = outlook(
    q,
    { week: { state: "sparse", points: [[at, q.week.left]] } },
    { events, at: q.at },
  ).week;
  return { events, stats, active, past, trend };
}
for (const explicit of [false, true]) {
  const f = scenario({ explicit });
  const a = run(f);
  assert.equal(a.active.length, 321);
  assert.equal(a.past.length, 201);
  assert.equal(a.stats.matched, 522);
  assert.equal(a.stats.week.count, 522);
  assert.equal(a.stats.week.value, null);
  assert.equal(a.stats.week.mixed, true);
  assert.equal(a.stats.week.cycles, 2);
  const excluded = a.events.find((e) => e[1] === "gap");
  assert.equal(excluded.bill.plan, null);
  assert.equal(auditPortion(a.events, "week").reasons.transition, 1);
  close(scopedValue(a.stats.week), 321 / 80);
  close(rollup(a.past).week.value, 201 / 40);
  assert.equal(a.past[0].bill.fee, 91);
  assert.equal(a.active[0].bill.fee, 200);
  assert.equal(a.active[0].bill.plan, "pro");
  assert.equal(a.past[0].bill.plan, "prolite");
  assert(!a.past.some((e) => e.bill.current));
  assert.match(shareLine(a.stats), /本期/);
  assert(!shareLine(a.stats).includes("累计"));
  const shuffled = {
    ...f,
    ledger: {
      ...f.ledger,
      events: f.ledger.events.toReversed
        ? f.ledger.events.toReversed()
        : f.ledger.events.slice().reverse(),
    },
  };
  close(run(shuffled).stats.week.currentValue, 321 / 80);
  assert(!a.trend.points.some((p) => p[0] < at - 6900));
  const plus = run(scenario({ kind: "plus", explicit }));
  assert.equal(plus.active.length, 321);
  assert.equal(plus.past.length, 21);
  assert.equal(plus.stats.week.mixed, true);
  assert.equal(plus.past[0].bill.fee, 17);
  assert.equal(plus.stats.short.active, false);
  assert.equal(plus.stats.short.past, true);
  assert.equal(plus.stats.short.eligible, 21);
  assert.equal(rollup(plus.active).short.eligible, 0);
  const r = run(scenario({ kind: "return", explicit }));
  assert.equal(r.active.length, 18);
  assert.equal(r.past.length, 522);
  assert.equal(r.stats.week.cycles, 3);
  assert.equal(r.stats.week.value, null);
  assert.equal(r.active[0].bill.portion.week.basis, "reference");
  assert(!r.trend.points.some((p) => p[0] < at - 1600));
}
// A changing window shape must not cause disjoint visits to Plus to merge.
for (const explicit of [true, false]) {
  const f = scenario({ kind: "return", explicit });
  const short1 = at + 4500,
    short2 = at + 14000;
  f.ledger.events = f.ledger.events.filter((r) => r[0] >= at - 7900);
  f.q.active = ["short", "week"];
  f.q.plan = "plus";
  f.q.short = { reset: short2, left: 76 };
  for (const i of [0, 2]) {
    const p = f.q.planPeriods[i];
    p.plan = "plus";
    p.short = i ? short2 : short1;
    for (const e of f.ledger.events)
      if (e[0] >= p.first && e[0] <= p.last) {
        e[10][0] = p.short;
        e[10][2] = explicit ? p.plan : "";
        e[10][3] = 76;
      }
  }
  const a = run(f);
  assert.equal(a.stats.week.cycles, 3);
  assert.equal(a.active.length, 18);
  assert(!a.active.some((e) => e[0] < at - 1600));
  assert.equal(a.stats.short.cycles, 2);
}
const w = scenario({ kind: "week" });
const recurrent = run(w);
assert.equal(recurrent.stats.week.cycles, 2);
assert(!recurrent.stats.week.mixed);
assert.equal(recurrent.active.length, 5);
assert.equal(recurrent.stats.week.previous, 5);
close(scopedValue(recurrent.stats.week), 5 / 40);
assert.equal(recurrent.trend.basis, "previous");
assert.equal(recurrent.trend.live.count, 5);
assert(recurrent.trend.points.every((p) => p[0] >= at - 90));
const old = run(scenario({ kind: "week", onlyOld: true }));
assert.equal(old.active.length, 0);
assert.equal(old.trend.rate, undefined);
assert(old.stats.week.past && !old.stats.week.active);
for (const mode of [
  "tier",
  "model",
  "gap",
  "refill",
  "change",
  "weak",
  "stale",
  "missing",
]) {
  const f = scenario({ kind: "week" });
  const p = f.q.planPeriods[0];
  if (mode === "tier") p.plan = "pro";
  if (mode === "model")
    f.ledger.events.forEach((e) => {
      if (e[0] < at - 90) e[2] = "gpt-6.2-sol";
    });
  if (mode === "gap") {
    p.week -= week;
    p.first -= week;
    p.last -= week;
    f.ledger.events.forEach((e) => {
      if (e[0] < at - 90) {
        e[0] -= week;
        e[10][1] -= week;
      }
    });
  }
  if (mode === "refill") f.ledger.events.at(-1)[10][4] = 1;
  if (mode === "change")
    f.q.planPeriods.unshift({
      ...p,
      plan: "pro",
      first: p.first - 300,
      last: p.first - 100,
    });
  if (mode === "weak") f.ledger.events = f.ledger.events.slice(0, 110);
  if (mode === "stale") f.q.unavailable = true;
  if (mode === "missing") f.q.planPeriods.shift();
  const a = run(f);
  assert.equal(a.stats.week.previous, 0, mode);
}
const T = at - 60,
  W = at + 10000,
  L = [null, W, "", null, 60];
const bounds = (plan, first, last = first) => ({
  plan,
  first,
  last,
  week: W,
  short: null,
});
const ev = (t, plan, modelName = model) => [
  t,
  "s0",
  modelName,
  500,
  0,
  2,
  0,
  "high",
  true,
  0,
  [null, W, plan, null, 40],
];
const find = tracking(
  [bounds("prolite", T - 60, T - 30), bounds("pro", T, T + 12)],
  [],
  {},
);
assert.equal(find(L, T - 45), "prolite");
assert.equal(find(L, T), "pro");
for (const t of [T - 100, T - 16, T + 30]) assert.equal(find(L, t), "conflict");
assert.equal(
  tracking([bounds("prolite", T), bounds("pro", T)])(L, T),
  "conflict",
);
assert.equal(
  tracking(
    [bounds("prolite", T - 20, T + 20)],
    [ev(T, "pro", "ccs-alt/" + model)],
  )(L, T),
  "prolite",
);
assert.equal(tracking([], [ev(T, "pro")])(L, T + 1), "conflict");
assert.equal(tracking([], [ev(T, "pro"), ev(T + 2, "pro")])(L, T + 1), "pro");
assert.equal(tracking([bounds("pro", T)], [], {})([null, W + 2500], T), null);
assert.equal(
  tracking([bounds("pro", T), bounds("other", T + 6)], [], {})(L, T + 3),
  "conflict",
);
assert.equal(tier("Pro_200"), "pro");
assert.equal(tier("Pro 20x"), null);
console.log(
  "PASS 8.7 Plus → Pro, Pro 100 → 200 → 100, same-reset plan boundaries, fees, 522/523, same-week data and independent forecasts.\nPASS weekly reset with confirmed new activity " +
    recurrent.stats.week.currentValue.toFixed(3) +
    "% vs prior " +
    rollup(recurrent.past).week.value.toFixed(3) +
    "%, no carry in 8 disallowed conditions.",
);
