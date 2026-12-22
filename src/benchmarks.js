// Optional local benchmarks. The source, dates and per-field precedence
// stay on the device. No path, filename or free-form metadata is retained.
import { rates } from "./pricelist";
const key = "kedu.localBenchmark.v1",
  fileKey = "kedu.localImport.v1";
export const fields = ["plus", "pro100", "pro200", "pro500", "plus5h"];
export const maxBytes = 32768;
export const baseline = Object.create(null);
export const shortBaseline = Object.create(null);
export const validModel = (model) =>
  typeof model === "string" && /^gpt-[a-z0-9.][a-z0-9.-]{0,62}$/.test(model);
const number = (n) => Number.isFinite(n) && n >= 0.01 && n <= 10000000;
const valid = (row) =>
  Array.isArray(row) &&
  row.length === 5 &&
  fields.every((_, i) => row[i] === null || number(row[i]));
const object = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
const manual = Object.create(null);
let current = null,
  previous = null,
  online = null;
export const manualFor = (m) => (manual[m] || Array(5).fill(null)).slice();
export const benchFor = (m) => [
  ...(baseline[m] || [null, null, null, null]),
  shortBaseline[m] ?? null,
];
export function fromFile(m, index) {
  return current?.rows[m]?.[index] ?? null;
}
export function fromOnline(m, index) {
  return online?.rows[m]?.[index] ?? null;
}
export function fallbackFor(m, index) {
  return fromFile(m, index) ?? fromOnline(m, index);
}
export function applyOnline(view) {
  const next = view?.connected
    ? decodeBench(JSON.stringify(view.document))
    : null;
  const source = view?.kind === "modeldial" ? "ModelDial 网页" : "授权接口";
  if (online?.doc === next?.doc && (!next || online?.source === source))
    return false;
  online = next && { ...next, source };
  refresh();
  return true;
}
export function coverageOnline() {
  let used = 0;
  for (const [model, row] of Object.entries(online?.rows || {}))
    for (let i = 0; i < row.length; i++)
      if (
        row[i] != null &&
        manual[model]?.[i] == null &&
        fromFile(model, i) == null
      )
        used++;
  return { count: online?.count ?? 0, used };
}
export function basisOf(m, index) {
  if (manual[m]?.[index] != null) return "手动设置";
  if (fromFile(m, index) != null) return "本机导入 · " + current.date;
  if (fromOnline(m, index) != null) return online.source + " · " + online.date;
  return null;
}
function install(m) {
  const row = manualFor(m).map((v, i) => v ?? fallbackFor(m, i));
  if (row.slice(0, 4).some((n) => n !== null)) baseline[m] = row.slice(0, 4);
  else delete baseline[m];
  if (row[4] != null) shortBaseline[m] = row[4];
  else delete shortBaseline[m];
}
function refresh() {
  for (const m of new Set([
    ...Object.keys(baseline),
    ...Object.keys(shortBaseline),
    ...Object.keys(manual),
    ...Object.keys(current?.rows || {}),
    ...Object.keys(online?.rows || {}),
  ]))
    install(m);
}
function validateDate(date) {
  return (
    typeof date === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}
function requireValid(ok, why) {
  if (!ok) throw Error(why);
}
export function decodeBench(data) {
  requireValid(
    typeof data === "string" && data.length <= maxBytes,
    "基准文件最大为 32 KB。",
  );
  let doc;
  try {
    doc = JSON.parse(data.replace(/^\uFEFF/, ""));
  } catch {
    throw Error("无法读取 JSON。请选择 UTF-8 编码的基准文件。");
  }
  requireValid(
    object(doc) &&
      doc.schema === "kedu-benchmark-v1" &&
      Object.keys(doc).length === 5,
    "文件格式不符。请使用 kedu-benchmark-v1 模板，不要包含账号信息。",
  );
  requireValid(
    doc.currency === "USD" && ["week", "month"].includes(doc.period),
    "仅支持美元 API 等值，周期填 week 或 month。",
  );
  requireValid(
    validateDate(doc.asOf),
    "请填写有效的基准日期，格式为 YYYY-MM-DD。",
  );
  requireValid(
    object(doc.models) && Object.keys(doc.models).length > 0,
    "请至少填写一个模型。",
  );
  const rows = Object.create(null);
  let count = 0;
  for (const [model, values] of Object.entries(doc.models)) {
    requireValid(
      validModel(model) && Object.hasOwn(rates, model),
      "含未支持的模型，请核对模型标识。",
    );
    requireValid(
      object(values) && Object.keys(values).length > 0,
      "模型下请至少填写一个基准。",
    );
    const row = Array(5).fill(null);
    for (const [field, v] of Object.entries(values)) {
      const i = fields.indexOf(field);
      requireValid(
        i >= 0,
        "套餐字段只支持 plus、pro100、pro200、pro500 和 plus5h。",
      );
      requireValid(
        number(v),
        "请用 0.01 到 10,000,000 之间的数字，空项请省略。",
      );
      const normalized = doc.period === "week" && i < 4 ? (v * 52) / 12 : v;
      requireValid(number(normalized), "折算后的月度等值超过范围。");
      row[i] = normalized;
      count++;
    }
    rows[model] = Object.freeze(row);
  }
  // All accepted strings have a restricted alphabet. Count the syntactic
  // key tokens too, since JSON.parse alone silently keeps a repeated key.
  const keys = data.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length;
  requireValid(
    keys === 5 + Object.keys(rows).length + count,
    "文件含重复字段，请只保留每一项的一个值。",
  );
  return Object.freeze({
    date: doc.asOf,
    period: doc.period,
    count,
    rows: Object.freeze(rows),
    doc: JSON.stringify(doc),
  });
}
export function describeChange(next) {
  let shadowed = 0,
    added = 0,
    changed = 0,
    removed = 0;
  const cells = [];
  for (const m of Object.keys(rates)) {
    const prior = benchFor(m);
    for (let i = 0; i < 5; i++) {
      const input = next?.rows[m]?.[i] ?? null;
      if (input === null && fromFile(m, i) === null) continue;
      const protectedValue = manual[m]?.[i] != null;
      const value = protectedValue ? manual[m][i] : (input ?? fromOnline(m, i));
      let note = "相同";
      if (protectedValue) {
        if (input != null) shadowed++;
        note = "保留手填";
      } else if (prior[i] !== value) {
        if (value === null) {
          note = "移除";
          removed++;
        } else if (prior[i] === null) {
          note = "新增";
          added++;
        } else {
          note = input === null ? "恢复在线" : "更新";
          changed++;
        }
      }
      cells.push({ model: m, i, before: prior[i], value, note, input });
    }
  }
  return { shadowed, added, changed, removed, cells };
}
export function importStatus() {
  return { current, previous };
}
function replace(next, backup) {
  try {
    localStorage.setItem(
      fileKey,
      JSON.stringify({
        active: next?.doc ?? null,
        backup: backup?.doc ?? null,
      }),
    );
  } catch {
    throw Error("本机存储暂时不可写，未更改折算基准。");
  }
  current = next;
  previous = backup;
  refresh();
}
export function importBench(raw) {
  const next = decodeBench(raw);
  if (next.doc === current?.doc) return false;
  replace(next, current);
  return true;
}
export function restoreBench() {
  if (!previous) throw Error("没有上一份文件。");
  replace(previous, null);
}
export function clearImport() {
  replace(null, null);
}
try {
  const doc = JSON.parse(localStorage.getItem(key) || "{}");
  if (object(doc))
    for (const [m, row] of Object.entries(doc))
      if (validModel(m) && valid(row)) manual[m] = row;
} catch {
  /* An invalid store must not disable measurement. */
}
try {
  const doc = JSON.parse(localStorage.getItem(fileKey) || "{}");
  if (doc?.active) current = decodeBench(doc.active);
  if (current && doc.backup) previous = decodeBench(doc.backup);
} catch {
  /* The manual layer remains independent. */
}
refresh();
export function saveBench(m, row) {
  if (!validModel(m) || !valid(row))
    throw Error("请填写 0.01 到 10,000,000 之间的美元金额，或留空。");
  const obj = { ...manual };
  if (row.every((n) => n === null)) delete obj[m];
  else obj[m] = row.slice();
  try {
    localStorage.setItem(key, JSON.stringify(obj));
  } catch {
    throw Error("本机存储暂时不可写，未更改折算基准。");
  }
  if (obj[m]) manual[m] = obj[m];
  else delete manual[m];
  install(m);
}
