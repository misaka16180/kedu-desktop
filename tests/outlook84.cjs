require("./benchmark-sample.cjs").seedNode();
const assert = require("node:assert/strict");
const m = {};
new Function(
  "module",
  require("esbuild").buildSync({
    stdin: {
      contents:
        'export * from "./src/outlook";export * from "./src/valuation";',
      resolveDir: process.cwd(),
    },
    write: false,
    bundle: true,
    format: "cjs",
  }).outputFiles[0].text,
)(m);
const { subscription, valueRow, outlook, equivalent } = m.exports;
const T = 2200000,
  W = T + 500000,
  H = T + 14000;
const q = {
  allowed: true,
  blocked: false,
  plan: "prolite",
  week: { left: 82, reset: W },
  short: { left: null, reset: null },
  at: T,
  active: ["week"],
};
const sub = subscription(q, null, 6.8);
const limits = (t, bal) => [null, W + (t % 48), "", null, bal];
function item(
  t,
  bal = 82,
  {
    m = "gpt-6.3-astra",
    c = 93000,
    i = 100000,
    o = 480,
    window = limits(t, bal),
    profile = sub,
  } = {},
) {
  const e = [t, "1", m, i, c, o, 0, "high", true, 0, window];
  e.bill = valueRow(e, { 1: ["a", "custom"] }, profile);
  return e;
}
const history = (n, step = 10, period = 900) =>
  Array.from({ length: n }, (_, j) =>
    item(T - j * step, 82 + Math.floor((j * step + 350) / period)),
  );
const forecast = (list, opts = {}, t = { state: "sparse" }) =>
  outlook({ ...q, ...opts }, { week: t }, { events: list, at: T }).week;
const equal = (a, b, epsilon = 0.0001) =>
  assert(Math.abs(a - b) < epsilon, [a, b]);
equal(equivalent("gpt-6.3-astra", "prolite", "week"), 2400*12/52, 0.01);
assert(!equivalent("gpt-6.3-astra", "prolite", "short"));
assert(!equivalent("unrecorded", "pro", "week"));
const regular = history(1100);
const result = forecast(regular);
assert.equal(result.basis, "combined");
equal(result.rate, 4);
equal(result.live.instant, 4);
equal(result.eta, T + (82 / 4) * 3600);
assert.equal(result.changes, 6);
assert.deepEqual(forecast(regular.slice().reverse()), result);
assert.deepEqual(
  forecast([
    ...regular,
    item(T, 23, { m: "ccs-relay/gpt-6.3-astra", o: 70000 }),
    item(T, 8, { window: [null, W + 9000, "", null, 8] }),
    item(T, 12, { window: [null, W, "pro", null, 12] }),
    item(T + 50),
  ]),
  result,
);
const rapid = regular.map((e, i) =>
  i < 6 ? item(T - 10 * i, 82, { o: 5000 }) : e,
);
const high = forecast(rapid);
assert(high.rate > result.rate && high.rate <= result.rate * 1.5);
assert(high.live.instant > high.rate * 1.6);
const sameSec = forecast([...regular, item(T)]);
assert.equal(sameSec.live.minuteCount, 7);
assert(sameSec.live.instant > result.live.instant);
const old = forecast(
  regular,
  { at: T + 200 },
  {
    state: "flat",
    points: [
      [T, 82],
      [T + 200, 82],
    ],
  },
);
assert(!old.rate);
const proof = history(180);
assert.equal(forecast(proof.slice(0, 12)).basis, "reference");
assert.equal(forecast([item(T - 1)]).basis, "reference");
assert.equal(forecast([item(T - 1)]).live.span, 60);
assert(
  forecast([item(T - 1, 82, { c: 0 })]).rate > forecast([item(T - 1)]).rate,
);
assert(!forecast([item(T - 1, 82, { m: "custom" })]).rate);
assert(!forecast([item(T - 1, 82, { c: null })]).rate);
assert(!forecast([item(T - 1, 82, { window: null })]).rate);
assert(!forecast([item(T - 121)]).rate);
const observed = forecast(
  [],
  {},
  {
    state: "sparse",
    points: [
      [T - 900, 83],
      [T - 610, 83],
      [T - 600, 82],
      [T, 82],
    ],
  },
);
assert.equal(observed.basis, "one");
equal(observed.rate, 4);
assert(
  !forecast(
    [],
    {},
    {
      state: "sparse",
      points: [
        [T - 20, 83],
        [T, 82],
      ],
    },
  ).rate,
);
assert(
  !forecast(
    [],
    {},
    {
      state: "sparse",
      points: [
        [T - 900, 97],
        [T - 22, 97],
        [T, 82],
      ],
    },
  ).rate,
);
assert(!forecast(regular, { allowed: false }).rate);
assert(!forecast(regular, { blocked: true }).rate);
assert(!forecast(regular, { unavailable: "api" }).rate);
assert(!forecast(regular, { week: { left: 0, reset: W } }).rate);
assert(!forecast(regular, { week: { left: 82, reset: T } }).rate);
assert(!forecast(regular, { week: { left: 82, reset: W + 2000 } }).rate);
assert.equal(
  forecast(
    regular,
    { week: { left: 82, reset: T + 500 } },
    { state: "reset", rate: 5, fitSeconds: 200 },
  ).state,
  "reset",
);
const refill = history(300);
for (let i = 26; i < refill.length; i++) refill[i][10][4] = 55;
assert.equal(forecast(refill).basis, "reference");
assert.equal(forecast(refill).live.count, 26);
assert(!forecast([item(T - 15, 55)]).rate); // balance increased after the only request
const expired = m.exports.lastMinute(result.live, T + 60);
assert.equal(expired.minuteCount, 0);
assert.equal(expired.instant, 0);
assert(result.live.minuteCount > 0);
const echoed = regular.slice();
echoed.splice(36, 0, item(T - 355, 83));
assert(Math.abs(forecast(echoed).rate - 4) < 0.08);
const plus = {
  ...q,
  plan: "plus",
  active: ["short", "week"],
  short: { left: 8, reset: H },
};
const a = subscription(plus, null, 6.8);
const both = outlook(
  plus,
  {},
  {
    at: T,
    events: [item(T - 10, 82, { window: [H, W, "plus", 8, 82], profile: a })],
  },
);
assert(both.week.rate > 0 && both.short.rate > both.week.rate);
assert.equal(both.week.limitedBy, "short");
assert.equal(both.short.basis, "reference");
assert(!outlook(q, {}, { at: T, events: regular }).short);
// No source change when the account meter alone is sufficient.
const meter = {
  state: "depletes",
  fitSeconds: 8400,
  rate: 5,
  eta: T + 59040,
  weak: true,
};
assert.equal(forecast([], {}, meter).basis, "meter");
assert.equal(forecast([], {}, meter).rate, 5);
assert(!forecast([], {}, { ...meter, majorStep: true }).basis);
for (let period of [45, 60, 90, 180, 450, 900, 1800]) {
  for (let phase of [0, 5, 11, 25]) {
    const n = Math.ceil((9 * period) / 5);
    const rows = Array.from({ length: n }, (_, j) =>
      item(T - j * 5, 82 + Math.floor((j * 5 + phase) / period)),
    );
    const t = forecast(rows);
    equal(t.observed, 3600 / period, 0.001);
    assert(Number.isFinite(t.rate) && t.rate > 0);
  }
}
console.log(
  "PASS: 28 cadence/phase traces, two windows, 82%, reset jitter, isolated channels/plans, sparse, burst suppression, quiet, expired, corrections, unsupported prices, one-minute comparison",
);
