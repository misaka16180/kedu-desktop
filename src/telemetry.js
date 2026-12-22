// Chart math, isolated from UI and from the scheduler. All intervals are
// half-open, with integer seconds, so one event belongs to exactly one bar.
export const metrics = {
  total: "Tokens",
  net: "非缓存用量",
  out: "输出",
  cost: "API 估值",
  member: "订阅成本估算",
  cache: "缓存命中率",
  hits: "HTTP 响应",
  count: "记录数",
};
export const steps = {
  hour: [60, 300, 600],
  five: [300, 900, 1800],
  today: [900, 1800, 3600],
  day: [900, 1800, 3600],
  week: [10800, 21600, 43200, 86400],
  month: [43200, 86400],
};
export const defaults = {
  hour: 300,
  five: 900,
  today: 1800,
  day: 3600,
  week: 21600,
  month: 86400,
};
export function stepName(s) {
  return s === 86400
    ? "每天"
    : s === 3600
      ? "每小时"
      : s > 3600
        ? "每 " + s / 3600 + " 小时"
        : s === 60
          ? "每分钟"
          : "每 " + s / 60 + " 分钟";
}
export const stamp = (r) => (Array.isArray(r) ? r[0] : r.t);
export const idOf = (r) => (Array.isArray(r) ? r[1] : r.id);

export function emptyMeasure() {
  return { rows: 0, missing: 0, value: 0, weight: 0, second: 0 };
}
// Native deltas and proxy receipts carry equivalent input/output counters.
// Never sum a percentage, never mix API equivalent and subscription allocation.
export function collect(m, r, metric, sign = 1) {
  const native = Array.isArray(r);
  m.rows += sign;
  if (metric === "hits" || metric === "count") {
    const status = native ? r[3] : r.code;
    m.value += sign;
    if (status >= 400) m.second += sign;
    return;
  }
  const i = native ? r[3] : r.i,
    c = native ? r[4] : r.c,
    o = native ? r[5] : r.o;
  if (metric === "member" || metric === "cost") {
    const price =
      metric === "member" ? r.bill?.member : native ? r.bill?.api : r.cost;
    if (!Number.isFinite(price)) {
      m.missing += sign;
      return;
    }
    m.value += sign * price;
    return;
  }
  if (metric === "cache") {
    if (c == null) {
      m.missing += sign;
      return;
    }
    m.weight += i * sign;
    m.value += c * sign;
    return;
  }
  if (metric === "out") {
    m.value += o * sign;
    return;
  }
  if (metric === "net" && c == null) {
    m.missing += sign;
    return;
  }
  m.value += (i + o - (metric === "net" ? c : 0)) * sign;
  if (metric === "total" && c == null) m.missing += sign;
  m.second += sign * (metric === "net" ? o : (c ?? 0));
}
export function reading(m, k) {
  if (!m.rows) return null;
  if (k === "cache")
    return m.weight > 0 && !m.missing ? m.value / m.weight : null;
  if (k !== "total" && m.missing === m.rows) return null;
  return Math.max(0, m.value);
}
export function measured(list, k) {
  const m = emptyMeasure();
  for (const r of list) collect(m, r, k);
  return { ...m, v: reading(m, k) };
}
export function niceMax(x, k) {
  if (k === "cache") return 1;
  if (x <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(x));
  const scale =
    [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((a) => a * base >= x) || 10;
  return k === "hits" || k === "count"
    ? Math.max(2, 2 * Math.ceil((scale * base) / 2))
    : scale * base;
}
function dayStart(t) {
  const d = new Date(t * 1000);
  d.setHours(0, 0, 0, 0);
  return d.getTime() / 1000;
}
function advance(t, step) {
  if (step < 86400) return t + step;
  const d = new Date(t * 1000);
  d.setDate(d.getDate() + 1);
  return d.getTime() / 1000;
}
export function timeline(
  rows,
  metric,
  span,
  from,
  at,
  step = defaults[span],
  full = false,
) {
  if (!steps[span]?.includes(step)) step = defaults[span] || 3600;
  const zero = dayStart(from);
  const first =
    step === 86400 ? zero : zero + Math.floor((from - zero) / step) * step;
  const all = [];
  for (let t = first; t <= at; t = advance(t, step)) {
    const end = advance(t, step);
    all.push({
      t,
      end,
      from: Math.max(t, from),
      to: Math.min(at + 1, end),
      partial: end > at + 1 || t < from,
      records: [],
      ...emptyMeasure(),
    });
  }
  for (const e of rows) {
    const t = stamp(e);
    if (t < from || t > at) continue;
    let index = Math.floor((t - first) / step);
    if (
      step === 86400 &&
      (!all[index] || t < all[index].t || t >= all[index].end)
    )
      index = all.findIndex((b) => b.t <= t && b.end > t);
    const b = all[index];
    if (!b) continue;
    collect(b, e, metric);
    b.records.push(e);
  }
  let top = null,
    firstValue = -1;
  for (let j = 0; j < all.length; j++) {
    const b = all[j];
    b.v = reading(b, metric);
    if (firstValue < 0 && b.rows) firstValue = j;
    if (b.v != null && (!top || b.v > top.v)) top = b;
  }
  // Trim only leading empty buckets, never fold an idle gap into an active bar.
  const trim =
    span === "today" && firstValue >= 3
      ? Math.min(firstValue, Math.max(0, all.length - 6))
      : 0;
  const shown = trim && !full ? all.slice(trim) : all;
  return { bins: shown, top, scale: niceMax(top?.v || 0, metric), trim, step };
}

// A time-indexed rolling 60 s sum. At second t it contains [t - 59, t].
// Each real receipt contributes exactly two edges. No resampling of missing data.
export function signal(rows, k, start, end) {
  const changes = new Map();
  function push(t, row, d) {
    if (!changes.has(t)) changes.set(t, []);
    changes.get(t).push([row, d]);
  }
  let latest = 0;
  for (const r of rows) {
    const t = stamp(r);
    if (t > end) continue;
    latest = Math.max(latest, t);
    if (t + 60 <= start) continue;
    push(t, r, 1);
    push(t + 60, r, -1);
  }
  const m = emptyMeasure(),
    points = [];
  for (const t of Array.from(changes.keys()).sort((a, b) => a - b)) {
    for (const [e, s] of changes.get(t)) collect(m, e, k, s);
    if (m.rows === 0) Object.assign(m, emptyMeasure());
    points.push({
      t,
      v: reading(m, k),
      count: m.rows,
      missing: m.missing,
      weight: m.weight,
    });
  }
  return { points, latest, k };
}
export function sample(points, t) {
  let lo = 0,
    hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  return points[lo - 1] || { t, v: null, count: 0, missing: 0 };
}
export function trace(signal, end, window) {
  const { points, k } = signal;
  const start = end - window,
    first = sample(points, start),
    last = sample(points, end);
  const frames = [{ ...first, t: start }];
  let peak = first.v || 0,
    missing = first.missing > 0;
  for (const p of points) {
    if (p.t <= start || p.t > end) continue;
    frames.push(p);
    if (p.v > peak) peak = p.v;
    if (p.missing) missing = true;
  }
  return { frames, start, end, last, peak, scale: niceMax(peak, k), missing };
}

// Cells, a whole weekday and the same hour across all dates share the
// underlying events. Calculate each aggregate from records (esp. cache hits).
export function calendar(rows, metric) {
  const groups = Array.from({ length: 168 + 24 + 7 }, () => []);
  for (const r of rows) {
    const d = new Date(stamp(r) * 1000);
    const h = d.getHours(),
      w = (d.getDay() + 6) % 7;
    groups[w * 24 + h].push(r);
    groups[168 + h].push(r);
    groups[192 + w].push(r);
  }
  const cells = groups.map((list) => ({
    ...measured(list, metric),
    records: list,
  }));
  const result = { cells };
  for (const [name, from, end] of [
    ["grid", 0, 168],
    ["hours", 168, 192],
    ["days", 192, 199],
  ]) {
    let high = 0,
      top = -1;
    for (let i = from; i < end; i++) {
      const v = cells[i].v;
      if (v != null && (top === -1 || v > high)) {
        top = i;
        high = v;
      }
    }
    result[name] = { high, top };
  }
  return result;
}
