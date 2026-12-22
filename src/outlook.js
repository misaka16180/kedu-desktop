// Local display only. Do not pass an extrapolated balance to the scheduler.
import { monthlyBase, compactModel, tier } from "./valuation";

const hour = 3600;
const valid = (x) => Number.isFinite(x) && x >= 0 && x <= 100;
const match = (t, reset) => Number.isInteger(t) && Math.abs(t - reset) <= 90;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

import { shortBaseline } from "./benchmarks";
// A short cap is independent. Never divide a weekly cap to invent one.
export function equivalent(model, plan, key) {
  if (key === "short")
    return plan === "plus"
      ? (shortBaseline[compactModel(model)] ?? null)
      : null;
  const m = monthlyBase(model, plan);
  return m ? (m * 12) / 52 : null;
}

function observations(q, key, reported, data) {
  const ix = key === "week" ? 1 : 0;
  const at = q.at,
    w = q[key],
    plan = tier(q.plan);
  const horizon = key === "week" ? 4 * hour : 2 * hour;
  const same = [],
    samples = new Map();
  const end = Math.max(at, data?.at || 0);
  if (data && at - data.at <= 60 && data.at - at <= 75) {
    // The ledger has already applied account scope, provider evidence and
    // deduplication. Explicitly check both the window and the recorded plan.
    for (const e of data.events) {
      const t = e[0],
        limits = e[10],
        bill = e.bill;
      if (
        !e[8] ||
        !bill?.official ||
        bill.priorTier ||
        (!bill.current && !bill.portion?.[key]?.cycle?.current) ||
        bill.portion?.[key]?.cycle?.latest === false ||
        !limits ||
        !match(limits[ix], w.reset) ||
        (plan && bill.plan !== plan) ||
        (limits[2] && tier(limits[2]) !== plan) ||
        t > end ||
        t < at - horizon ||
        t >= w.reset
      )
        continue;
      const left = limits[ix + 3];
      if (t <= at && valid(left))
        samples.set(t, Math.min(samples.get(t) ?? 100, left));
      same.push(e);
    }
  }
  const recovered = samples.size;
  // A fresh account reading has priority over concurrent generation receipts.
  for (const [t, v] of reported.points || [])
    if (t >= at - horizon && t <= at && valid(v)) samples.set(t, v);
  samples.set(at, w.left);
  const sorted = [...samples].sort((a, b) => a[0] - b[0]);
  const recent = [];
  let startAt = -Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const pair = sorted[i],
      prev = recent.at(-1);
    if (prev) {
      if (pair[0] - prev[0] > 720) {
        recent.length = 0;
        startAt = pair[0];
      } else if (pair[1] > prev[1]) {
        // A late response can briefly re-report the previous percentage.
        // Discard only a one-step echo that demonstrably returns within
        // 90 s. Never fold an unconfirmed refill into the previous balance.
        let j = i + 1,
          returned = false;
        if (pair[1] - prev[1] <= 1)
          while (j < sorted.length && sorted[j][0] - pair[0] <= 90) {
            if (sorted[j][1] <= prev[1]) {
              returned = true;
              break;
            }
            if (sorted[j][1] > prev[1] + 1) break;
            j++;
          }
        if (returned) {
          i = j - 1;
          continue;
        }
        recent.length = 0;
        startAt = pair[0];
      }
    }
    recent.push(pair);
  }
  // A replenishment during the last five minutes invalidates request
  // weights from before it, even when the quoted reset did not move.
  return {
    rows: same.filter((e) => e[0] >= startAt),
    pts: recent,
    end,
    plan,
    recovered,
  };
}

function transitions(pts, at, key) {
  const changes = [];
  for (let j = 1; j < pts.length; j++) {
    const [a, x] = pts[j - 1],
      [b, y] = pts[j];
    if (y < x)
      changes.push({ t: (a + b) / 2, left: y, amount: x - y, gap: b - a });
  }
  if (!changes.length) return null;
  const last = changes.at(-1);
  const offsets = changes.slice(-7);
  let start = offsets.length - 1;
  while (start > 0) {
    const v = offsets[start];
    if (
      v.gap > 150 ||
      v.amount > 2 ||
      offsets[start - 1].gap > 150 ||
      offsets[start - 1].amount > 2
    )
      break;
    start--;
  }
  const first = offsets[start];
  const n = offsets.length - start - 1,
    delta = first.left - last.left,
    span = last.t - first.t;
  if (n > 0 && span >= 90 && delta > 0) {
    const cadence = span / n;
    if (at - last.t > Math.max(360, cadence * 2.35)) return null;
    const rate = (delta * hour) / span;
    return {
      start: first.t,
      stop: last.t,
      span,
      delta,
      n,
      rate,
      latest: last.t,
    };
  }
  // One rounded change is not a full interval. Only extrapolate an observed
  // decline over a meaningful elapsed time, never the final 15-second step.
  const spanAll = at - pts[0][0],
    drop = pts[0][1] - pts.at(-1)[1];
  if (
    changes.length === 1 &&
    drop > 0 &&
    drop <= 2 &&
    spanAll >= (key === "week" ? 300 : 180) &&
    at - last.t < Math.max(300, spanAll * 0.7)
  ) {
    return {
      span: spanAll,
      delta: drop,
      n: 0,
      rate: (drop * hour) / spanAll,
      latest: last.t,
    };
  }
  return null;
}

function localSpeed(obs, k, anchor) {
  const { rows, end, plan } = obs;
  let newest = 0,
    first = end,
    total = 0,
    current = 0,
    count = 0,
    minuteCount = 0,
    calibrated = 0,
    baseCount = 0,
    noBench = false,
    missing = false;
  const models = new Set();
  const list = [];
  for (const e of rows) {
    const t = e[0];
    const now = t > end - 300;
    const base = anchor?.n >= 1 && t > anchor.start && t <= anchor.stop;
    if (!now && !base) continue;
    const api = e.bill.api;
    if (!(api > 0)) {
      if (now) missing = true;
      if (base) calibrated = NaN;
      continue;
    }
    const cap = equivalent(e[2], plan, k);
    if (!cap) noBench = true;
    models.add(compactModel(e[2]));
    list.push({ api, cap, t, now, base, piece: e.bill.portion?.[k] });
  }
  if (missing || !list.length || (noBench && models.size !== 1)) return null;
  for (const e of list) {
    const amount = noBench ? e.api : (e.api * 100) / e.cap;
    if (e.base) {
      calibrated += amount;
      baseCount++;
    }
    if (!e.now) continue;
    newest = Math.max(newest, e.t);
    first = Math.min(first, e.t);
    total += amount;
    count++;
    if (e.t > end - 60) {
      current += amount;
      minuteCount++;
    }
  }
  if (!(total > 0) || end - newest > 120) return null;
  // Start with a whole rolling minute. Expand to five as activity accumulates,
  // retaining gaps and idle seconds. A single event is never divided by its age.
  const span = rows.some((e) => e[0] <= end - 300)
    ? 300
    : clamp(end - first + 1, 60, 300);
  const anchored =
    anchor?.n >= 1 &&
    baseCount >= 4 &&
    calibrated > 0 &&
    (noBench ||
      (anchor.delta / calibrated >= 0.15 && anchor.delta / calibrated <= 6));
  // After a pause the short series may not contain a full drop. Reuse
  // verified calibration from this same period before a generic sample.
  const active = list.filter((e) => e.now);
  const periodFit =
    !anchored &&
    active.length > 0 &&
    active.every(
      ({ piece }) =>
        (piece?.basis === "local" || piece?.basis === "previous") &&
        piece.basis === active[0].piece.basis &&
        piece.cycle?.latest &&
        piece.cycle === active[0].piece.cycle &&
        Number.isFinite(piece.value) &&
        piece.value > 0,
    );
  if (
    !anchored &&
    !periodFit &&
    (noBench || active.some((e) => e.piece?.basis === "conflict"))
  )
    return null;
  if (periodFit) {
    total = 0;
    current = 0;
    for (const e of active) {
      total += e.piece.value;
      if (e.t > end - 60) current += e.piece.value;
    }
  }
  const factor = anchored ? anchor.delta / calibrated : 1;
  return {
    rate: ((total * hour) / span) * factor,
    instant: current * 60 * factor,
    minute: list
      .filter((e) => e.now && e.t > end - 60)
      .map((e) => [
        e.t,
        periodFit
          ? 60 * e.piece.value
          : 60 * factor * (noBench ? e.api : (e.api * 100) / e.cap),
      ])
      .sort((a, b) => a[0] - b[0]),
    end,
    span,
    count,
    minuteCount,
    anchored,
    periodFit,
    previous: !!(periodFit && active[0].piece.basis === "previous"),
    reference: !anchored && !periodFit,
  };
}

// Expire readings even if the filesystem did not change. This runs only
// in the open detail, without rebuilding the full historical projection.
export function lastMinute(live, at) {
  if (!live?.minute) return live;
  let instant = 0,
    minuteCount = 0;
  for (const [t, amount] of live.minute)
    if (t > at - 60 && t <= at) {
      instant += amount;
      minuteCount++;
    }
  return { ...live, instant, minuteCount };
}

// Only retain a chart's end points and actual changes for very dense histories.
// This never alters the samples used in the forecast.
function plot(pts) {
  return pts.length < 320
    ? pts
    : pts.filter(
        (p, i) =>
          i === 0 ||
          i === pts.length - 1 ||
          p[1] !== pts[i - 1][1] ||
          p[1] !== pts[i + 1][1] ||
          Math.floor(p[0] / 120) !== Math.floor(pts[i - 1][0] / 120),
      );
}
function compose(q, key, t, data) {
  const w = q[key];
  if (!valid(w?.left) || w.left === 0 || !(w.reset > q.at)) return t;
  const obs = observations(q, key, t, data);
  const anchor = transitions(obs.pts, q.at, key);
  const live = localSpeed(obs, key, anchor);
  const regular =
    t.rate > 0 && Number.isFinite(t.rate) && t.fitSeconds > 0 && !t.majorStep;
  const evidence = obs.recovered && obs.pts.length > 1;
  const chart =
    evidence && obs.pts[0][0] < (t.points?.[0]?.[0] ?? Infinity)
      ? plot(obs.pts)
      : t.points;
  const extra = { live, points: chart, observed: anchor?.rate };
  // Prefer the existing time-weighted meter for dense readings. If only a
  // short sample is available, the longer series of level crossings wins.
  let basis, rate, span;
  if (evidence && anchor?.n >= 1 && (!regular || t.weak || t.changes < 3)) {
    basis = "history";
    rate = anchor.rate;
    span = anchor.span;
  } else if (regular) {
    basis = "meter";
    rate = t.rate;
    span = t.fitSeconds;
  } else if (anchor?.n >= 1) {
    basis = "history";
    rate = anchor.rate;
    span = anchor.span;
  } else if (live?.rate > 0 && (t.state !== "idle" || live.minuteCount >= 2)) {
    basis = live.previous
      ? "previous"
      : live.periodFit
        ? "calibrated"
        : "reference";
    rate = live.rate;
    span = live.span;
  } else if (anchor?.n === 0 && !t.majorStep && t.state !== "idle") {
    basis = "one";
    rate = anchor.rate;
    span = anchor.span;
  }
  if (!rate || !Number.isFinite(rate)) return { ...t, ...extra };
  // At least one full step-to-step interval. Give recent load one third of
  // the estimate at most, limiting one-off spikes in long forecasts.
  const base = rate;
  if (
    live?.anchored &&
    live.count >= 3 &&
    basis !== "one" &&
    basis !== "reference"
  ) {
    // Small departures fit within integer rounding noise. React more to a
    // sustained workload change than to a 5% wobble within one level.
    const shift = Math.abs(live.rate / base - 1);
    const weight =
      (Math.min(1, live.count / 12) *
        Math.min(1, anchor.n / 2) *
        clamp(shift / 0.45, 0.2, 1)) /
      3;
    rate = base + (clamp(live.rate, 0.25 * base, 2.5 * base) - base) * weight;
    basis = "combined";
  }
  if (basis === "meter") return { ...t, ...extra, basis };
  const { at } = q;
  const until = at + (w.left * hour) / rate;
  const weak =
    basis !== "combined" ||
    anchor.n < 3 ||
    until - at > 12 * span ||
    Math.abs(base - live.rate) > 0.35 * base;
  const variation =
    basis === "reference" ||
    basis === "previous" ||
    basis === "calibrated" ||
    basis === "one"
      ? 0
      : Math.max(
          rate * 0.1,
          rate / Math.max(1, anchor?.delta || 1),
          live ? Math.abs(live.rate - rate) : 0,
        );
  const early = variation
    ? at + (Math.max(0, w.left - 1) * hour) / (rate + variation)
    : null;
  const late =
    variation && rate > variation
      ? at + ((w.left + 1) * hour) / (rate - variation)
      : null;
  return {
    ...extra,
    rate,
    basis,
    base,
    weak,
    count: obs.pts.length,
    fitSeconds: span,
    changes: anchor?.n,
    delta: anchor?.delta,
    state:
      until < w.reset
        ? "depletes"
        : early && early < w.reset
          ? "border"
          : "reset",
    eta: until < w.reset ? until : null,
    early: early && early < w.reset ? early : null,
    late: late && late < w.reset ? late : null,
    budget: (w.left * hour) / (w.reset - at),
  };
}

export function outlook(q, usage, data) {
  if (
    !q ||
    q.unavailable ||
    q.allowed !== true ||
    q.blocked ||
    !q.active?.length
  )
    return usage || {};
  const out = {};
  for (const k of q.active) out[k] = compose(q, k, usage?.[k] || {}, data);
  // Re-evaluate joint limits for all visible windows after calibration.
  if (q.active.length === 2 && out.short && out.week) {
    const { short, week } = out;
    for (const [k, other] of [
      ["short", "week"],
      ["week", "short"],
    ]) {
      const x = out[k],
        y = out[other];
      out[k] = {
        ...x,
        limitedBy:
          x.eta && (y.state === "empty" || (y.eta || Infinity) < x.eta)
            ? other
            : null,
        waitAdjusted: null,
      };
    }
    if (week.eta && short.rate > 0 && q.short.reset > q.at) {
      const first = q.short.reset;
      const rest =
        week.eta -
        q.at -
        Math.min(first - q.at, (q.short.left * hour) / short.rate);
      if (rest > 0) {
        const running = Math.min(18000, (100 * hour) / short.rate);
        const waits = Math.max(0, Math.ceil(rest / running) - 1);
        const end = first + rest + waits * (18000 - running);
        if (end < q.week.reset) out.week.waitAdjusted = end;
      }
    }
  }
  return out;
}
