require("./benchmark-sample.cjs").seedNode();
const esbuild = require("esbuild"),
  assert = require("node:assert/strict");
const mod = {};
const result = esbuild.buildSync({
  entryPoints: ["src/telemetry.js"],
  bundle: true,
  format: "cjs",
  write: false,
});
new Function("module", result.outputFiles[0].text)(mod);
const { timeline, signal, sample, trace, measured, niceMax, calendar } =
  mod.exports;
const event = (t, i, c, o, api = null, member = null) =>
  Object.assign([t, "local", "example", i, c, o, 0, "high", true, 0], {
    bill: { api, member },
  });
const row = (e) => ({
  t: e[0],
  id: e[1],
  model: e[2],
  i: e[3],
  c: e[4],
  o: e[5],
  cost: e.bill.api,
  bill: e.bill,
});
const native = [
  event(1000, 120, 90, 6, 1, 0.03),
  event(1005, 80, 10, 2, 0.5, 0.1),
  event(1005, 100, 50, 5, 0.2),
  event(1060, 2, null, 3),
];
for (const rows of [native, native.map(row)]) {
  const s = signal(rows, "total", 1000, 1150);
  for (const [t, v, n] of [
    [999, null, 0],
    [1000, 126, 1],
    [1004, 126, 1],
    [1005, 313, 3],
    [1059, 313, 3],
    [1060, 192, 3],
    [1065, 5, 1],
    [1119, 5, 1],
    [1120, null, 0],
  ]) {
    const result = sample(s.points, t);
    assert.deepEqual([result.v, result.count], [v, n], "at " + t);
  }
  assert.equal(trace(s, 1090, 80).peak, 313);
  assert.equal(trace(s, 1090, 30).peak, 192);
  assert.equal(trace(s, 1090, 30).last.v, 5);
  assert.equal(sample(signal(rows, "net", 1000, 1099).points, 1064).v, 127);
  assert.equal(sample(signal(rows, "net", 1000, 1099).points, 1065).v, null);
  assert.equal(measured(rows.slice(0, 3), "cache").v, 0.5);
  assert.equal(measured(rows, "cache").v, null);
  assert.equal(measured(rows, "out").v, 16);
  assert.equal(measured(rows, "cost").v, 1.7);
  assert.equal(measured(rows, "member").v, 0.13);
  assert.equal(measured(rows, "member").missing, 2);
  assert.equal(measured(rows, "count").v, 4);
}
const day = new Date(2026, 11, 21, 0, 0, 0).getTime() / 1000;
const h = day + 14 * 3600;
const actual = [
  event(h - 1, 7, 0, 1),
  event(h, 3, 0, 5),
  event(h + 1799, 12, 3, 0),
  event(h + 1800, 20, 11, 1),
  event(h + 1854, 21, 0, 0),
];
const list = timeline(actual, "total", "today", day, h + 1840, 1800);
assert.equal(list.bins.length, 6);
assert.equal(list.bins.at(-1).partial, true);
assert.equal(list.top.v, 21);
assert.equal(list.bins.at(-2).v, 20);
assert.equal(list.bins.at(-2).second, 3);
assert.equal(list.bins.at(-1).t, h + 1800);
assert.equal(list.bins.at(-1).to, h + 1841);
assert.equal(
  list.bins.reduce((s, b) => s + b.rows, 0),
  4,
);
assert.equal(
  timeline(actual, "total", "today", day, h + 1840, 1800, true).bins.length,
  30,
);
const response = timeline(
  [
    [h, 1, "g", 502],
    [h, 2, "g", 200],
  ],
  "hits",
  "hour",
  h - 22,
  h + 72,
  60,
);
assert.equal(response.top.v, 2);
assert.equal(response.top.second, 1);
assert.equal(
  timeline(actual, "member", "today", day, h + 1840, 1800, true).top,
  null,
);
const hour = calendar(
  [event(h, 1, 0, 1), event(h + 86400, 2, 1, 2), event(h + 7 * 86400, 3, 0, 3)],
  "total",
);
assert.equal(hour.grid.high, 8);
assert.equal(hour.hours.high, 12);
assert.equal(hour.hours.top, 182);
assert.equal(hour.days.high, 8);
assert.equal(hour.cells[14].v, 8);
assert.equal(hour.cells[182].records.length, 3);
assert.equal(hour.cells[192].records.length, 2);
assert.equal(niceMax(99, "count"), 100);
assert.equal(niceMax(0.23, "cache"), 1);
assert.equal(niceMax(0, "cost"), 1);
// Independent sliding reference over unsorted, duplicated, missing and future receipts.
let seed = 939;
function rand() {
  seed = (seed * 48271) % 2147483647;
  return seed;
}
const mixed = Array.from({ length: 380 }, (_, i) =>
  event(
    day + (rand() % 5000),
    100 + (rand() % 190),
    i % 17 ? rand() % 100 : null,
    rand() % 500,
    i % 5 ? (rand() % 75) / 100 : null,
    i % 6 ? (rand() % 30) / 1e6 : null,
  ),
);
for (const k of ["total", "net", "out", "cache", "member", "count", "cost"]) {
  const s = signal(mixed, k, day + 100, day + 4700);
  for (let t = day + 100; t <= day + 4700; t += 3) {
    const selected = mixed.filter((e) => e[0] > t - 60 && e[0] <= t);
    const expected = measured(selected, k),
      got = sample(s.points, t);
    assert.equal(expected.rows, got.count);
    assert.equal(expected.missing, got.missing);
    if (expected.v == null) assert.equal(got.v, null);
    else assert(Math.abs(got.v - expected.v) < 1e-8);
  }
}
console.log(
  "PASS rolling 60s, cache weighting, currency coverage, active hours, clock boundaries, 10,738 rolling reference checks",
);
