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
  portionText,
  outlook,
} = mod.exports;
const T = 1797918254;
const { q, ledger } = require("./window86.cjs")(T);
const { events, meta } = ledger;
const runtime = (raw, account = q) => {
  const plan = subscription(account, null, 6.8);
  return attachShares(
    raw.map((e) => Object.assign(e.slice(), { bill: valueRow(e, meta, plan) })),
    account,
  );
};
const near = (x, y, e = 0.000001) =>
  assert(Number.isFinite(x) && Math.abs(x - y) <= e, [x, y]);
const rows = runtime(events),
  z = rollup(rows),
  audit = auditPortion(rows, "week");
assert.equal(z.rows, 4866);
assert.equal(z.matched, 4668);
assert.equal(z.short.eligible, 0);
assert.equal(z.short.noPlan, 90);
assert.equal(z.week.local, 4668);
assert.equal(z.week.eligible, 4764);
assert.deepEqual(audit.reasons, {
  account: 12,
  period: 90,
  price: 96,
  conflict: 0,
  sample: 0,
});
assert.equal(audit.missed, 198);
assert.equal(audit.span.start, 95);
assert.equal(audit.span.end, 53);
near(z.week.value, 4668 / 113);
assert(!shareLine(z).includes("5 小时"));
const wouldBe =
  (rows
    .filter((e) => e.bill.plan && e.bill.api)
    .reduce((a, e) => a + e.bill.api, 0) *
    100) /
  548;
near(wouldBe, 83, 0.05);
const filtered = rollup(rows.filter((e) => e[1] === "s1"));
near(filtered.week.value, filtered.week.count / 113);
const groups = Object.keys(meta).map(
  (id) => rollup(rows.filter((e) => e[1] === id)).week.value,
);
near(
  groups.reduce((a, b) => a + b, 0),
  z.week.value,
);
near(rollup(runtime(events.slice().reverse())).week.value, z.week.value);
const clean = events.filter((e) => e[2] === "gpt-6.3-astra" && !e[10][0]);
const oneMissing = clean.map((e, i) =>
  i === 600 ? Object.assign(e.slice(), { 2: "" }) : e,
);
const good = rollup(runtime(clean));
const degraded = rollup(runtime(oneMissing));
assert.equal(degraded.week.local, good.week.local - 1);
near(good.week.value - degraded.week.value, 1 / 113);
// One gap must not be imputed from its neighbours. A model with a price
// but no subscription benchmark cannot steal a different model's factor.
for (const model of ["new-unpriced", "gpt-6-luna", "ccs-ext/gpt-6.3-astra"]) {
  const alt = clean.map((e, i) =>
    i === 180 ? Object.assign(e.slice(), { 2: model }) : e,
  );
  const list = runtime(alt);
  assert.equal(list[180].bill.portion?.week?.value ?? null, null);
  assert.equal(rollup(list).week.local, good.week.local - 1);
}
const noPrice = events.filter((e) => !e[2]);
assert.equal(rollup(runtime(noPrice)).week.value, null);
const noPlan = events.filter((e) => e[10]?.[0]);
assert.equal(rollup(runtime(noPlan)).short.eligible, 0);
function constant(n, left = 98, opts = {}) {
  return Array.from({ length: n }, (_, j) => [
    T - j * 5,
    "s0",
    "gpt-6.3-astra",
    204000,
    203000,
    206,
    0,
    "high",
    true,
    0,
    [null, opts.reset || q.week.reset, opts.plan || "prolite", null, left],
  ]);
}
const bad = runtime(constant(600), { ...q, week: { ...q.week, left: 98 } });
assert.equal(rollup(bad).week.value, null);
assert.equal(auditPortion(bad, "week").reasons.conflict, 600);
assert.equal(
  rollup(runtime(constant(600, null), { ...q, week: { ...q.week, left: 98 } }))
    .week.conflicts,
  600,
);
assert.equal(
  rollup(
    runtime(constant(600, null), {
      ...q,
      week: { ...q.week, left: 98, reset: q.week.reset - 2000 },
    }),
  ).week.conflicts,
  0,
);
assert.equal(
  rollup(
    runtime(constant(600, null), {
      ...q,
      plan: "plus",
      week: { ...q.week, left: 98 },
    }),
  ).week.conflicts,
  0,
);
assert.equal(
  rollup(
    runtime(constant(600, null), {
      ...q,
      unavailable: true,
      week: { ...q.week, left: 98 },
    }),
  ).week.conflicts,
  0,
);
assert.equal(
  rollup(
    runtime(constant(600, null), {
      ...q,
      at: T - 20,
      week: { ...q.week, left: 98 },
    }),
  ).week.conflicts,
  0,
);
assert.equal(
  rollup(runtime(constant(2, 100), { ...q, week: { ...q.week, left: 100 } }))
    .week.count,
  2,
);
const topup = constant(10, 78).concat(
  constant(10, 39).map((e) => Object.assign(e.slice(), { 0: e[0] - 600 })),
);
const loaded = runtime(topup);
assert.equal(rollup(loaded).week.cycles, 2);
assert.equal(auditPortion(loaded, "week").span, null);
assert.equal(loaded.filter((e) => e.bill.portion.week.cycle.latest).length, 10);
console.log(
  "PASS mixed history",
  z.rows,
  "priced",
  z.matched,
  "benchmark",
  wouldBe.toFixed(2),
  "local",
  portionText(z.week.value),
  "observed",
  audit.span.start - audit.span.end,
);
console.log(
  "PASS order, missing model, unsupported model, third-party, plan switch, refills, conflicting estimates and window isolation",
);

// A just-arrived one-step echo must not drop past calibration. A small
// sustained increase starts a new observation even before the next reset.
const echo = clean.map((e) => e.slice());
echo[0][10] = echo[0][10].slice();
echo[0][10][4] = echo[1][10][4] + 1;
const echoed = rollup(runtime(echo));
assert.equal(echoed.week.local, good.week.local);
near(echoed.week.value, good.week.value);
const gradual = constant(30, 61).concat(
  constant(12, 60).map((e) => Object.assign(e.slice(), { 0: e[0] - 150 })),
);
const renewed = runtime(gradual);
assert.equal(rollup(renewed).week.cycles, 2);
assert.equal(
  renewed.filter((e) => e.bill.portion.week.cycle.latest).length,
  30,
);
// Simulate a long idle period and new work while the account still shows
// a flat percentage. Keep the most recent local same-period scale.
const resumed = constant(10, 53).concat(
  clean.map((e) => Object.assign(e.slice(), { 0: e[0] - 18000 })),
);
const resumedRows = runtime(resumed);
const forecast = outlook(
  q,
  {
    week: {
      state: "sparse",
      points: [
        [T - 45, 53],
        [T, 53],
      ],
    },
  },
  { at: T, events: resumedRows },
).week;
assert.equal(forecast.basis, "calibrated");
assert(!forecast.live.reference);
assert.equal(forecast.live.count, 10);
near(forecast.live.instant, (10 / 113) * 60);
near(forecast.rate, (10 / 113) * 60);
const noFit = outlook(
  { ...q, week: { ...q.week, left: 98 } },
  { week: { state: "sparse" } },
  { at: T, events: bad },
).week;
assert(!noFit.rate);
assert(!noFit.live);
console.log(
  "PASS trailing echo, sustained 1% refill, after-idle fallback, and contradictory forecasting input",
);
