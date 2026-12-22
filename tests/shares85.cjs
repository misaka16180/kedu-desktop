require("./benchmark-sample.cjs").seedNode();
const assert = require("node:assert/strict"),
  mod = { exports: {} };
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
new Function("module", "exports", b.outputFiles[0].text)(mod, mod.exports);
const {
  valueRow,
  subscription,
  attachShares,
  rollup,
  shareLine,
  portionText,
  reconcile,
  equivalent,
} = mod.exports;
const T = 1797870600,
  S = T + 7400,
  W = T + 450000;
const eq = (x, y) => assert(Math.abs(x - y) < 1e-7, x + " != " + y);
function record(o = {}) {
  const {
    id = "a",
    t = T,
    model = "gpt-6.3-astra",
    input = 15000,
    cache = 1000,
    output = 100,
    single = true,
    limits = [S, W, "plus", 25, 60],
    plan = "plus",
    provider = "custom",
    fee = 0,
    fx = 6.8,
  } = o;
  const quota = {
    at: T,
    plan,
    short: { reset: S },
    week: { reset: W },
    active: ["short", "week"],
  };
  const sub = subscription(quota, fee, fx);
  const e = [t, id, model, input, cache, output, 0, "high", single, 0, limits];
  e.bill = valueRow(e, { [id]: ["", provider] }, sub);
  return e;
}
const calc = (rs) => rollup(attachShares(rs));
const raw = record(),
  single = calc([raw]);
eq(single.short.value, (100 * raw.bill.api) / (16));
eq(single.week.value, (100 * raw.bill.api) / ((430 * 12) / 52));
assert.equal(single.short.local, 0);
assert.equal(single.week.cycles, 1);
assert.notEqual(single.short.value, single.week.value);
eq(calc([record({ fee: 8999, fx: 9.1 })]).short.value, single.short.value);
eq(
  calc([record({ limits: [S, W, "plus", 1, 3] })]).week.value,
  single.week.value,
);
assert(calc([record({ cache: 14000 })]).week.value < single.week.value);
assert(calc([record({ output: 200 })]).week.value > single.week.value);
const pro = calc([record({ limits: [null, W, "prolite", null, 80] })]);
eq(
  pro.week.value,
  (raw.bill.api * 100) / equivalent("gpt-6.3-astra", "prolite", "week"),
);
assert.equal(pro.short.value, null);
assert.equal(pro.short.eligible, 0);
assert.equal(
  calc([record({ limits: [S, null, "plus", 25, null] })]).week.value,
  null,
);
for (const config of [
  { model: "ccs-example/gpt-6.3-astra" },
  { limits: null },
  { single: false },
  { provider: "proxy" },
  { cache: null },
  { model: "unknown" },
  { limits: [S + 934, W + 600, ""] },
  { limits: [S, W, "other"] },
  { limits: [T - 1, T - 1, "plus"] },
  { limits: [S + 86400, W + 604800, "plus"] },
]) {
  const a = calc([record(config)]);
  assert.equal(a.matched, 0, JSON.stringify(config));
  assert.equal(a.short.value, null);
  assert.equal(a.week.value, null);
}
const hist = calc([
  record(),
  record({ t: T - 16000, limits: [S - 18000, W, "plus", 88, 88] }),
  record({ limits: [S + 50, W + 42, "plus", 60, 82] }),
]);
assert.equal(hist.short.cycles, 2);
assert.equal(hist.week.cycles, 1);
eq(hist.short.value, single.short.value * 3);
assert(shareLine(hist).includes("累计"));
const multi = calc(
  Array.from({ length: 230 }, (_, j) =>
    record({ t: T - j, limits: [S, W, "plus", 25, 60] }),
  ),
);
// An identical reset and a 25% balance cannot support >100% in one period.
assert.equal(multi.short.value, null);
assert.equal(multi.short.conflicts, 230);
assert(multi.week.value > 0);
// More than 100% is valid across distinct periods.
const across = calc(
  Array.from({ length: 230 }, (_, j) => {
    const prior = j >= 115 ? 18000 : 0;
    return record({ t: T - j - prior, limits: [S - prior, W, "plus", 5, 60] });
  }),
);
assert.equal(across.short.cycles, 2);
assert(across.short.value > 100);
assert.equal(portionText(null), "—");
assert.equal(portionText(0), "0%");
assert.equal(portionText(0.0000001), "<0.0001%");
const rows = Array.from({ length: 81 }, (_, i) =>
  record({
    id: i % 2 ? "a" : "b",
    input: 10000,
    t: T - (80 - i) * 10,
    limits: [
      S + (i % 17),
      W + (i % 39),
      "plus",
      30 - Math.floor(i / 10),
      90 - Math.floor(i / 20),
    ],
  }),
);
const z = calc(rows);
eq(z.short.value, 8.1);
eq(z.week.value, 4.05);
assert.equal(z.short.local, 81);
assert.equal(z.week.local, 81);
eq(rollup(rows.filter((r) => r[1] === "a")).short.value, 4);
eq(rollup([rows[0]]).short.value, 0.1);
eq(rollup([rows[10]]).short.value, 0.1); // exactly the same as a row that did not cross a step
eq(calc(rows.slice().reverse()).week.value, z.week.value);
// Simultaneous observations of the same drop share its weight.
const parallel = rows.flatMap((r) =>
  ["a", "b"].map((id) =>
    record({ id, input: 5000, cache: 500, output: 50, t: r[0], limits: r[10] }),
  ),
);
const grouped = calc(parallel);
eq(grouped.short.value, z.short.value);
eq(grouped.week.value, z.week.value);
eq(rollup(parallel.filter((r) => r[1] === "a")).short.value, 4.05);
eq(rollup([parallel[20]]).short.value, 0.05);
eq(rollup([parallel[21]]).short.value, 0.05);
const sparse = calc([
  record({ t: T - 420, limits: [S, W, "plus", 99, 85] }),
  record({ t: T, limits: [S, W, "plus", 95, 84] }),
]);
assert.equal(sparse.short.local, 0);
eq(sparse.short.value, single.short.value * 2);
const mixed = calc([
  record(),
  record({ limits: null }),
  record({ cache: null }),
  record({ model: "ccs-ext/gpt-6.3-astra" }),
]);
assert.equal(mixed.matched, 1);
assert.equal(mixed.official, 2);
assert.equal(mixed.week.count, 1);
assert.equal(mixed.rows, 4);
const cc = [
  T,
  "a",
  "gpt-6.3-astra",
  15000,
  1000,
  100,
  1,
  11,
  25,
  200,
  "OpenAI",
  0,
  3,
  "row",
  true,
];
const matched = reconcile([cc], [raw]).get(cc);
assert(matched);
eq(rollup([{ bill: { ...matched } }]).week.value, single.week.value);
assert.equal(reconcile([cc, cc.slice()], [raw]).size, 0);
const many = Array.from({ length: 32000 }, (_, j) =>
  record({
    t: T - j * 2,
    id: "thread" + (j % 70),
    input: 1300,
    cache: 1290,
    output: 1,
    limits: [S - Math.floor((j * 2 + 7400) / 18000) * 18000, W, "plus", 60, 70],
  }),
);
const start = performance.now(),
  large = calc(many);
assert.equal(large.matched, 32000);
assert.equal(large.week.cycles, 1);
assert.equal(large.short.cycles, 4);
console.log(
  "PASS allowance by request, scope, renewal, jitter, cache, fee, third-party and proxy evidence. 32k share attribution",
  Math.round(performance.now() - start),
  "ms",
);
