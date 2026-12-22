// The actual distribution starts without a third-party subscription table.
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const fake = new Map();
const key = "kedu.localBenchmark.v1",
  model = "gpt-6.3-astra";
const result = esbuild.buildSync({
  stdin: {
    contents:
      'export * from "./src/shares";export * from "./src/valuation";export * from "./src/benchmarks";export * from "./src/outlook";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "cjs",
  write: false,
});
const boot = (
  storage = { getItem: (k) => fake.get(k), setItem: (k, v) => fake.set(k, v) },
) => {
  const mod = { exports: {} };
  new Function("module", "exports", "localStorage", result.outputFiles[0].text)(
    mod,
    mod.exports,
    storage,
  );
  return mod.exports;
};
const m = boot(),
  none = Array(5).fill(null);
assert.deepEqual(m.benchFor(model), none);
assert.equal(m.monthlyBase(model, "prolite"), null);
assert.equal(m.estimate(model, 9, "prolite"), null);
assert.deepEqual(m.benchFor("constructor"), none);
const { q, ledger } = require("./window86.cjs")(1797918254);
function calculate(snapshot, events, paid = null) {
  const subscription = m.subscription(snapshot, paid, 6.8);
  return m.attachShares(
    events.map((e) =>
      Object.assign(e.slice(), {
        bill: m.valueRow(e, ledger.meta, subscription),
      }),
    ),
    snapshot,
  );
}
const rows = calculate(q, ledger.events),
  z = m.rollup(rows);
assert.equal(z.week.local, 4668);
assert(Math.abs(z.week.value - 4668 / 113) < 1e-6);
const counted = rows.filter((e) => e.bill.member != null);
assert.equal(counted.length, 4668);
for (const e of counted) {
  assert.equal(e.bill.memberBasis, "local");
  assert.equal(e.bill.portion.week.basis, "local");
  assert(
    Math.abs(e.bill.member - (e.bill.portion.week.value * 12) / 52) < 1e-8,
  );
}
const comp = m.comparePlans(rows);
assert.equal(comp.count, 4668);
assert.equal(comp.entries[1].local, 4668);
assert(
  Math.abs(
    comp.entries[1].value - counted.reduce((n, e) => n + e.bill.member, 0),
  ) < 1e-7,
);
for (const i of [0, 2, 3]) assert.equal(comp.entries[i].value, null);
assert.equal(m.comparePlans(rows, "pending").count, 0);
const single = [ledger.events[0]];
assert.equal(calculate(q, single)[0].bill.member, null);
const paidTotal = calculate(q, ledger.events, 340).reduce(
  (n, e) => n + (e.bill.member || 0),
  0,
);
assert(Math.abs(paidTotal - (z.week.value * 6) / 52) < 1e-6);
const one = [null, 1800, null, null, 13];
for (const bad of [
  [],
  null,
  {},
  [NaN, ...none.slice(1)],
  ["3", null, null, null, null],
  [-1, null, null, null, null],
  [1e8, null, null, null, null],
])
  assert.throws(() => m.saveBench(model, bad));
assert.throws(() => m.saveBench("__proto__", one));
assert.equal(fake.size, 0);
m.saveBench(model, one);
assert.equal(m.estimate(model, 9, "prolite"), 0.5);
assert.equal(m.estimate(model, 9, "plus"), null);
assert.equal(m.estimate("gpt-6.2-sol", 9, "prolite"), null);
assert.deepEqual(boot().benchFor(model), one);
assert.deepEqual(boot({ getItem: () => "{" }).benchFor(model), none);
const denied = boot({
  getItem: () => fake.get(key),
  setItem: () => {
    throw Error("blocked");
  },
});
assert.throws(() => denied.saveBench(model, none), /未更改/);
assert.deepEqual(denied.benchFor(model), one);
let bill = calculate(q, single)[0].bill;
assert.equal(bill.member, (bill.api * 100) / 1800);
assert.equal(bill.portion.week.basis, "reference");
m.saveBench(model, none);
assert.deepEqual(boot().benchFor(model), none);
assert.equal(calculate(q, single)[0].bill.member, null);
console.log(
  "PASS no embedded baseline, missing evidence, weekly calibration, custom monthly cost, storage failure and reset.",
);
