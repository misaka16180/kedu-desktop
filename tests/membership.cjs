require("./benchmark-sample.cjs").seedNode();
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const js = buildSync({
  entryPoints: ["src/valuation.js"],
  bundle: true,
  format: "cjs",
  write: false,
}).outputFiles[0].text;
const mod = {};
new Function("module", js)(mod);
const {
  valueRow,
  price,
  rateFor,
  reconcile,
  subscription,
  billTotal,
  estimate,
  recordPeriods,
  tracking,
  tier,
  plans,
} = mod.exports;
const time = 1800000000,
  reset = time + 360000,
  m = "gpt-6.3-astra";
const windowFor = (plan, short = null, week = reset) => ({
  at: time,
  plan,
  active: short ? ["short", "week"] : ["week"],
  short: { reset: short },
  week: { reset: week },
});
const sub = subscription(windowFor("prolite"), null, 6.8);
const e = [
  time,
  "A",
  m,
  235200,
  234668,
  886,
  1,
  "high",
  true,
  0,
  [null, reset + 27, ""],
];
const meta = { A: ["", "custom"] };
const b = (e, s = sub) => valueRow(e, meta, s);
const v = b(e);
assert.equal(sub.name, "Pro 100");
for (const [k, val] of Object.entries({
  prolite: "Pro 100",
  pro: "Pro 200",
  promax: "Pro 500",
  plus: "Plus",
  pro_100: "Pro 100",
  pro_500: "Pro 500",
}))
  assert.equal(plans[tier(k)].name, val);
assert.equal(tier("free"), null);
assert.equal(tier("constructor"), null);
assert.equal(v.provider, "OpenAI 官方");
assert.equal((v.api * 6.8).toFixed(2), "0.91");
assert.equal((v.member * 6.8).toFixed(2), "0.04");
assert.equal(((234668 / 235200) * 100).toFixed(1), "99.8");
assert.equal(estimate(m, v.api, "plus"), (v.api * 20) / 430);
assert.equal(estimate(m, v.api, "pro"), (v.api * 200) / 4800);
assert.equal(estimate(m, v.api, "promax"), (v.api * 500) / 11000);
assert.equal(estimate("gpt-6.2-sol", v.api, "prolite"), (v.api * 100) / 2300);
assert.equal(
  b(e, subscription(windowFor("prolite"), 340, 6.8)).member,
  v.member / 2,
);
assert.equal(b(e, subscription(windowFor("free"), null, 6.8)).member, null);
assert.equal(
  b(e, subscription(windowFor("prolite", null, reset + 999), null, 6.8)).member,
  null,
);
const change = (index, value) => e.map((x, j) => (index === j ? value : x));
for (const other of [
  change(2, "ccs-relaycore/" + m),
  change(8, false),
  change(10, null),
]) {
  assert(!b(other).official);
  assert.equal(b(other).member, null);
}
for (const other of [
  change(2, "missing"),
  change(9, 1),
  change(4, null),
  change(10, [time + 1000, reset, ""]),
  change(10, [null, reset, "other"]),
]) {
  assert.equal(b(other).member, null);
}
assert.equal(b(change(10, [time + 1200, reset, "plus"])).plan, "plus");
assert.equal(
  billTotal([v, b(change(10, null)), b(change(10, [time + 103, reset, ""]))])
    .matched,
  1,
);
assert.equal(price(m, 272000, 0, 100), 2.18);
assert.equal(
  price(m, 272001, 100, 100),
  ((272001 - 100) * 16 + 100 * 0.8 + 60 * 100) / 1e6,
);
assert.equal(price(m, 272001, 100, 100, 0, false), null);
assert.equal(price(m, 1000, 200, 100, 10), null);
assert.equal(price("constructor", 1000, 200, 100), null);
assert.deepEqual(rateFor("gpt-6.1-terra", 182), [1, 0.05, 5]);
const r = [
  time - 6,
  "A",
  m,
  235200,
  234668,
  886,
  0.141,
  1,
  2,
  200,
  "OpenAI 官方",
  0,
  1,
  77,
  true,
];
e.bill = v;
assert.equal(reconcile([r], [e]).get(r).member, v.member);
for (const list of [
  [r, r.slice()],
  [r, [...r.slice(0, 14), false]],
  [[time - 13, ...r.slice(1)]],
  [[time, "B", ...r.slice(2)]],
])
  assert.equal(reconcile(list, [e]).size, 0);
assert.equal(reconcile([r], [e, e.slice()]).size, 0);
let periods = recordPeriods([], sub, time);
assert.equal(periods.length, 1);
assert.equal(recordPeriods(periods, sub, time).length, 1);
const next = subscription(windowFor("pro", null, reset + 3600), null, 6.8);
const then = { ...next, findPeriod: tracking(periods) };
assert.equal(b(e, then).plan, "prolite");
assert.equal(b(e, { ...next, findPeriod: tracking([]) }).member, null);
periods = recordPeriods(
  periods,
  subscription(windowFor("pro"), null, 6.8),
  time,
);
assert.equal(b(e, { ...sub, findPeriod: tracking(periods) }).member, null);
assert.equal(recordPeriods(periods, {}, time + 40 * 86400).length, 0);
console.log(
  "PASS 8.2 membership, period conflicts/expiry, model & cache rates, independent channel evidence, unique matches",
);
