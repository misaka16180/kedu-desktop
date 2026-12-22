const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { outputFiles } = esbuild.buildSync({
  stdin: {
    resolveDir: process.cwd(),
    contents:
      'export * from "./src/valuation";export * from "./src/benchmarks";export * from "./src/outlook";',
  },
  bundle: true,
  format: "cjs",
  write: false,
});
const db = new Map();
function load(readonly = false) {
  const mod = { exports: {} };
  new Function("module", "exports", "localStorage", outputFiles[0].text)(
    mod,
    mod.exports,
    {
      getItem: (k) => db.get(k),
      setItem: (k, v) => {
        if (readonly) throw Error();
        db.set(k, v);
      },
    },
  );
  return mod.exports;
}
const a = "gpt-6.3-astra",
  b = "gpt-6.2-sol",
  k = load();
const doc = {
  schema: "kedu-benchmark-v1",
  currency: "USD",
  period: "week",
  asOf: "2026-01-01",
  models: {
    [a]: { plus: 30, plus5h: 9, pro100: 90, pro200: 120, pro500: 450 },
    [b]: { pro100: 240 },
  },
};
const str = (extra = {}) => JSON.stringify({ ...doc, ...extra });
for (const s of [
  "{",
  "null",
  "[]",
  str({ schema: "raw" }),
  str({ version: 2 }),
  str({ asOf: "2026-02-29" }),
  str({ period: "year" }),
  str({ currency: "CNY" }),
  str({ models: null }),
  str({ models: {} }),
  str({ models: { [a]: {} } }),
  str({ models: { [a]: { pro100: null } } }),
  str({ models: { [a]: { pro100: 10000000 } } }),
  str({ models: { [a]: { pro100: 0 } } }),
  str({ models: { [a]: { pro100: "1" } } }),
  str({ models: { [a]: { pro100: true } } }),
  str({ models: { [a]: { pro5h: 5 } } }),
  str({ models: { [a]: { pro100: -42 } } }),
  str({ models: { ["__proto__"]: { plus: 5 } } }),
  str({ models: { ["gpt-example-unknown"]: { plus: 5 } } }),
  str().replace('"plus":30', '"plus":30,"plus":30'),
  str().replace('"plus":30', '"pl\\u0075s":10,"plus":30'),
  str().replace('"plus":30', '"plus":1e900'),
  str().padEnd(k.maxBytes + 1, " "),
])
  assert.throws(() => k.importBench(s));
assert.equal(db.size, 0);
const data = k.decodeBench("\ufeff" + str());
assert.equal(data.count, 6);
assert.equal(k.describeChange(data).added, 6);
assert.equal(k.monthlyBase(a, "prolite"), null);
assert(k.importBench(str()));
assert.equal(k.importBench(str()), false);
assert.deepEqual(k.benchFor(a), [130, 390, 520, 1950, 9]);
assert.equal(k.equivalent(a, "plus", "short"), 9);
assert.equal(k.equivalent(a, "prolite", "short"), null);
assert.equal(k.equivalent(a, "prolite", "week"), 90);
assert.equal(k.equivalent(b, "plus", "short"), null);
assert.equal(k.basisOf(a, 1), "本机导入 · 2026-01-01");
const before = load(true);
assert.throws(() => before.clearImport(), /未更改/);
assert.deepEqual(before.benchFor(a), k.benchFor(a));
k.saveBench(a, [null, 222, null, null, null]);
assert.equal(k.basisOf(a, 1), "手动设置");
assert.equal(k.manualFor(a)[3], null);
assert.deepEqual(load().benchFor(a), [130, 222, 520, 1950, 9]);
const second = str({
  asOf: "2026-01-02",
  period: "month",
  models: { [a]: { pro100: 888, pro200: 999 } },
});
const diff = k.describeChange(k.decodeBench(second));
assert.deepEqual(
  [diff.shadowed, diff.removed, diff.changed, diff.added],
  [1, 4, 1, 0],
);
k.importBench(second);
assert.equal(k.importStatus().previous.date, doc.asOf);
assert.deepEqual(k.benchFor(b), Array(5).fill(null));
assert.deepEqual(k.benchFor(a), [null, 222, 999, null, null]);
const fresh = load();
fresh.restoreBench();
assert.deepEqual(fresh.benchFor(a), [130, 222, 520, 1950, 9]);
assert.equal(fresh.monthlyBase(b, "prolite"), 1040);
assert.throws(() => fresh.restoreBench());
const event = (model, api) =>
  Object.assign([0, 0, model], {
    bill: { official: true, plan: "prolite", api },
  });
const plans = fresh.comparePlans([event(a, 1), event(b, 2)]);
assert.deepEqual(
  plans.entries.map((p) => p.missing),
  [1, 0, 1, 1],
);
assert.equal(plans.entries[0].value, null);
assert(Math.abs(plans.entries[1].value - (100 / 222 + 200 / 1040)) < 1e-10);
fresh.clearImport();
assert.equal(load().importStatus().current, null);
assert.equal(load().importStatus().previous, null);
assert.deepEqual(load().benchFor(a), [null, 222, null, null, null]);
db.set("kedu.localImport.v1", "{");
assert.equal(load().importStatus().current, null);
assert.equal(load().benchFor(a)[1], 222);
console.log(
  "PASS strict local JSON, duplicate keys, independent 5h, weekly/monthly, manual overrides, malformed input, rollback, persistence, coverage and clear.",
);

// Online values must never overwrite explicit choices or get serialized
// into the renderer's persistent store. Disconnect restores the old view.
const online = { connected: true, kind: "modeldial", document: doc };
const beforeOnline = JSON.stringify([...db]);
assert.equal(fresh.applyOnline(online), true);
assert.equal(fresh.applyOnline(online), false);
assert.equal(fresh.basisOf(a, 0), "ModelDial 网页 · 2026-01-01");
assert.equal(fresh.basisOf(a, 1), "手动设置");
assert.deepEqual(fresh.coverageOnline(), { count: 6, used: 5 });
assert.deepEqual(fresh.benchFor(a), [130, 222, 520, 1950, 9]);
assert.equal(fresh.equivalent(a, "plus", "short"), 9);
assert.equal(JSON.stringify([...db]), beforeOnline);
assert.equal(load().monthlyBase(a, "plus"), null);
fresh.importBench(second);
assert.equal(fresh.basisOf(a, 2), "本机导入 · 2026-01-02");
assert.deepEqual(fresh.benchFor(a), [130, 222, 999, 1950, 9]);
assert.deepEqual(fresh.coverageOnline(), { count: 6, used: 4 });
assert.equal(
  fresh.describeChange(null).cells.find((row) => row.i === 2).value,
  520,
);
fresh.clearImport();
assert.equal(fresh.basisOf(a, 2), "ModelDial 网页 · 2026-01-01");
assert.throws(() =>
  fresh.applyOnline({ ...online, document: { ...doc, period: "year" } }),
);
assert.equal(fresh.monthlyBase(a, "pro"), 520);
assert.equal(fresh.applyOnline({ ...online, kind: "custom" }), true);
assert.equal(fresh.basisOf(a, 2), "授权接口 · 2026-01-01");
assert.equal(fresh.applyOnline({ connected: false }), true);
assert.deepEqual(fresh.benchFor(a), [null, 222, null, null, null]);
console.log(
  "PASS online precedence, same-document no-op, monthly and short coverage, reset and no renderer cache.",
);
