// Local attribution only. No estimate is written to the scheduler or account.
// Percentages use a full allowance as their denominator, never the remaining balance.
// Calculate each receipt in the full ledger before the UI filters by thread or time.
import { equivalent } from "./outlook";
import { compactModel, tier } from "./valuation";

export const windows = ["short", "week"];
export const names = { short: "5 小时", week: "每周" };
const durations = { short: 18000, week: 604800 };
const skew = 90;
const known = (x) => Number.isFinite(x) && x >= 0;
const reading = (x) => known(x) && x <= 100;
const median = (xs) => {
  const list = xs.slice().sort((a, b) => a - b),
    i = Math.floor(list.length / 2);
  return list.length % 2 ? list[i] : (list[i - 1] + list[i]) / 2;
};

// A receipt can report the same integer balance as dozens of neighbours.
// Estimate the weight of 1% from several complete step-to-step intervals.
// Never charge the request crossing an integer boundary for the entire step.
function learn(entries, model) {
  const normalized = model === null;
  const ratios = [];
  let sum = 0,
    count = 0,
    previous = null,
    mark = null,
    observed = 0;
  for (let i = 0; i < entries.length; ) {
    const t = entries[i].t;
    let left = Infinity,
      price = 0,
      bad = false,
      n = 0;
    // Collect simultaneous receipts together. Ordering of sessions is arbitrary.
    do {
      const e = entries[i++];
      const amount = normalized
        ? e.reference
        : e.model === model
          ? e.api
          : null;
      if (!(amount > 0)) bad = true;
      else price += amount;
      if (known(e.left) && e.left <= 100) left = Math.min(left, e.left);
      n++;
    } while (i < entries.length && entries[i].t === t);
    if (bad || left === Infinity || (previous && t - previous.t > 180)) {
      mark = null;
      previous = null;
      sum = 0;
      count = 0;
      if (bad || left === Infinity) continue;
    }
    sum += price;
    count += n;
    if (previous) {
      const drop = previous.left - left;
      if (drop < 0) {
        // assign() isolates sustained refills. A late one-step echo,
        // including the newest response, must not erase earlier intervals.
        if (drop >= -1 && t - previous.t <= skew) continue;
        mark = null;
        sum = price;
        count = n;
      } else if (drop > 0 && drop <= 2 && t - previous.t <= 120) {
        if (mark) {
          const span = t - mark.t;
          const cost = sum - mark.sum;
          const ratio = (mark.left - left) / cost;
          if (
            span >= 12 &&
            count - mark.count >= 2 &&
            cost > 0 &&
            (!normalized || (ratio >= 0.15 && ratio <= 4))
          )
            ratios.push(ratio);
        }
        mark = { t, left, sum, count };
      } else if (drop > 0) mark = null;
    }
    previous = { t, left };
    observed++;
  }
  if (ratios.length < 2 || observed < 7) return null;
  const mid = median(ratios);
  const clean = ratios.filter((x) => Math.abs(x / mid - 1) <= 0.35);
  if (clean.length < 2 || clean.length < ratios.length * 0.6) return null;
  return { factor: median(clean), pairs: clean.length };
}

// Use the records with a price AND a known allowance for joint calibration.
// A hole ends only the affected measurement interval. A model without a
// quota benchmark can still be calibrated from consecutive, same-model data.
function assign(group, k, quota, previous) {
  const a = group.entries;
  if (!a.length) return;
  a.sort((x, y) => x.t - y.t);
  const slices = [[]];
  let last;
  for (let i = 0; i < a.length; ) {
    const t = a[i].t;
    let j = i,
      left = Infinity;
    while (j < a.length && a[j].t === t) {
      if (reading(a[j].left)) left = Math.min(left, a[j].left);
      j++;
    }
    // A real top-up can keep its original reset time. Never charge the
    // pre-top-up period to the new balance. Brief one-step echoes are handled
    // by learn(). A same-second pair is always assigned to the same slice.
    if (left !== Infinity) {
      if (last && left > last.left) {
        let refill = left - last.left > 1 || t - last.t > skew;
        if (!refill) {
          // Confirm a small sustained increase using the next distinct
          // timestamps. A single out-of-order response is not a new cycle.
          for (let n = j; n < a.length; ) {
            const stamp = a[n].t;
            let next = Infinity;
            while (n < a.length && a[n].t === stamp) {
              if (reading(a[n].left)) next = Math.min(next, a[n].left);
              n++;
            }
            if (next === Infinity) continue;
            if (next <= last.left) break;
            if (stamp - t >= skew || next - last.left > 1) {
              refill = true;
              break;
            }
          }
        }
        if (refill) slices.push([]);
      }
      last = { t, left };
    }
    while (i < j) slices.at(-1).push(a[i++]);
  }
  const comparable = !!(
    quota &&
    !quota.unavailable &&
    tier(quota.plan) &&
    quota.active?.length &&
    quota.active.every((key) => quota[key]?.reset > quota.at)
  );
  for (let i = 0; i < slices.length; i++) {
    const current = i === slices.length - 1 && !group.prior;
    const active =
      comparable &&
      current &&
      quota.active.includes(k) &&
      tier(quota.plan) === group.plan &&
      Math.abs(quota[k].reset - group.reset) <= skew;
    const verified = priceSlice(
      slices[i],
      k,
      {
        reset: group.reset,
        plan: group.plan,
        phase: group.phase,
        lastAt: slices[i].at(-1).t,
        current: active,
        past: comparable && !active,
        latest: current,
        part: i + 1,
        parts: slices.length,
      },
      active ? quota : null,
      active && slices.length === 1 ? previous : null,
    );
    if (slices.length === 1) return verified;
  }
}

function priceSlice(entries, k, cycle, quota, previous) {
  const fit =
    entries.length >= 7 && entries.some((e) => e.reference > 0)
      ? learn(entries, null)
      : null;
  const standalone = new Map();
  for (const e of entries) {
    if (e.cap == null && e.api > 0 && !standalone.has(e.model)) {
      standalone.set(
        e.model,
        entries.length >= 7 ? learn(entries, e.model) : null,
      );
    }
  }
  let total = 0,
    measuredTotal = 0;
  let last = null;
  for (const e of entries) {
    const size = e.cap == null ? e.api : e.reference;
    const local = e.cap == null ? standalone.get(e.model) : fit;
    const prior = !local && previous?.get(e.model);
    const calibration = local || prior;
    const measured = calibration && known(size) && known(e.api);
    const value = measured ? size * calibration.factor : e.reference;
    const valid = known(e.api) && known(value);
    const piece = (e.bill.portion[k] = {
      cycle,
      t: e.t,
      left: reading(e.left) ? e.left : null,
      value: valid ? value : null,
      basis: !valid
        ? "unknown"
        : measured
          ? prior
            ? "previous"
            : "local"
          : "reference",
      comparisons: measured ? calibration.pairs : 0,
      capacity: !valid
        ? null
        : measured
          ? (e.cap ?? 100) / calibration.factor
          : e.cap,
    });
    if (valid) {
      total += value;
      if (measured && !prior) measuredTotal += value;
    }
    if (piece.left != null) {
      if (!last || e.t > last.t || piece.left < last.left) last = piece;
    }
  }
  const latest = entries.at(-1);
  const snapshot = quota?.[k];
  const account =
    quota &&
    !quota.unavailable &&
    quota.active?.includes(k) &&
    tier(quota.plan) === cycle.plan &&
    cycle.current &&
    Math.abs(snapshot?.reset - cycle.reset) <= skew &&
    reading(snapshot?.left) &&
    quota.at >= latest.t &&
    quota.at < snapshot.reset;
  // Receipt balances are rounded. Use the freshest comparable balance only
  // for a consistency check. Do not scale a user's sessions to fill the
  // entire account (other devices can consume part of the same allowance).
  const edge = account ? { left: snapshot.left, t: quota.at } : last;
  const bound =
    edge && edge.t >= latest.t ? Math.min(100, 100 - edge.left + 1) : 100;
  const badTotal = total > bound + 1e-8;
  if (badTotal) {
    const keepLocal = measuredTotal <= bound + 1e-8;
    for (const e of entries) {
      const part = e.bill.portion[k];
      if (part.value == null || (keepLocal && part.basis === "local")) continue;
      part.basis = "conflict";
      part.value = null;
      part.capacity = null;
    }
  }
  // With no supplied benchmark we can estimate the monthly allocation
  // from a measured weekly share. Never infer it from a five-hour allowance.
  if (k === "week")
    for (const e of entries) {
      const piece = e.bill.portion.week;
      if (
        e.bill.member == null &&
        e.bill.fee > 0 &&
        known(piece.value) &&
        (piece.basis === "local" || piece.basis === "previous")
      ) {
        e.bill.member = ((piece.value / 100) * e.bill.fee * 12) / 52;
        e.bill.memberBasis = piece.basis;
      }
    }
  return !badTotal;
}

// At most one complete adjacent week, same profile, plan and model. Only
// use fresh measurements from that week. Never transfer a rate or balance.
function previousWeights(previous, group, quota) {
  if (
    !previous?.verified ||
    !quota ||
    quota.unavailable ||
    group.plan !== tier(quota.plan) ||
    group.prior ||
    previous.prior ||
    group.phase ||
    previous.phase ||
    previous.plan !== group.plan ||
    !(Math.abs(group.reset - quota.week?.reset) <= skew) ||
    Math.abs(group.reset - previous.reset - durations.week) > 2 * skew ||
    (quota.planPeriods || []).some(
      (p) =>
        p.week &&
        tier(p.plan) !== group.plan &&
        p.week >= previous.reset - skew &&
        p.week <= group.reset + skew,
    )
  )
    return null;
  const models = new Set(group.entries.map((e) => e.model));
  const result = new Map();
  for (const model of models) {
    const rows = previous.entries;
    if (
      !rows.some(
        (e) => e.model === model && e.bill.portion.week.basis === "local",
      )
    )
      continue;
    const fit = learn(rows, model);
    if (!fit || fit.pairs < 3) continue;
    const cap = equivalent(model, group.plan, "week");
    const factor = cap ? (fit.factor * cap) / 100 : fit.factor;
    if (cap && (factor < 0.15 || factor > 4)) continue;
    result.set(model, { factor, pairs: fit.pairs });
  }
  return result;
}
export function attachShares(events, quota = null) {
  // Group short and weekly windows independently. Renewing a short allowance
  // neither resets the week nor changes its weight. A fixed anchor avoids drift.
  const groups = { short: new Map(), week: new Map() };
  for (const e of events) {
    const bill = e.bill,
      limits = e[10],
      t = e[0];
    if (!bill?.official || !e[8] || !limits || !Number.isFinite(t)) continue;
    bill.portion = {};
    for (let i = 0; i < 2; i++) {
      const k = windows[i],
        reset = limits[i];
      if (
        !Number.isSafeInteger(reset) ||
        reset <= t ||
        reset > t + durations[k] + 180
      )
        continue;
      const plan = bill.plan;
      const map = groups[k];
      const minute = Math.floor(reset / 60);
      let g = null;
      for (let m = minute - 2; m <= minute + 2; m++) {
        const list = map.get(m);
        if (!list) continue;
        for (const c of list) {
          if (
            c.plan === plan &&
            c.phase === (bill.phase || 0) &&
            c.prior === !!bill.priorTier &&
            Math.abs(c.reset - reset) <= skew &&
            (!g || Math.abs(c.reset - reset) < Math.abs(g.reset - reset))
          )
            g = c;
        }
      }
      if (!g) {
        g = {
          plan,
          reset,
          phase: bill.phase || 0,
          prior: !!bill.priorTier,
          entries: [],
        };
        if (!map.has(minute)) map.set(minute, []);
        map.get(minute).push(g);
      }
      const cap = plan ? equivalent(e[2], plan, k) : null;
      const api = bill.api;
      g.entries.push({
        t,
        model: compactModel(e[2]),
        bill,
        api,
        cap,
        left: limits[3 + i],
        reference: cap && known(api) ? (api * 100) / cap : null,
      });
    }
  }
  for (const k of windows) {
    const ordered = Array.from(groups[k].values())
      .flat()
      .sort((a, b) => a.reset - b.reset);
    let previous = null;
    for (let i = 0; i < ordered.length; i++) {
      const g = ordered[i];
      if (g.plan) {
        // A split week, missing plan or multiple plans at the same
        // reset cannot be used as a calibration source.
        const simple =
          k === "week" &&
          !(ordered[i - 1]?.reset >= g.reset - skew) &&
          !(ordered[i + 1]?.reset <= g.reset + skew);
        const prior = simple ? previousWeights(previous, g, quota) : null;
        g.verified = assign(g, k, quota, prior);
        previous = simple ? g : null;
      } else
        for (const e of g.entries)
          e.bill.portion[k] = {
            value: null,
            basis: "noPlan",
            cycle: { reset: g.reset, plan: null },
          };
    }
  }
  return events;
}

const bucket = () => ({
  value: null,
  count: 0,
  eligible: 0,
  conflicts: 0,
  noPlan: 0,
  local: 0,
  previous: 0,
  cycles: 0,
  tier: null,
  mixed: false,
  active: false,
  past: false,
  currentValue: null,
  first: null,
});
export function rollup(rows) {
  const stats = {
    short: bucket(),
    week: bucket(),
    rows: rows.length,
    official: 0,
    uncertain: 0,
    matched: 0,
  };
  let sets;
  for (const r of rows) {
    const b = r.bill;
    if (!b?.official) continue;
    stats.official++;
    if (b.planUncertain) stats.uncertain++;
    if (!b.portion) continue;
    let matched = false;
    for (const k of windows) {
      const piece = b.portion[k];
      if (!piece) continue;
      const x = stats[k];
      if (!piece.cycle?.plan) {
        x.noPlan++;
        continue;
      }
      x.eligible++;
      x.tier ??= piece.cycle.plan;
      if (x.tier !== piece.cycle.plan) x.mixed = true;
      if (piece.cycle.current) x.active = true;
      if (piece.cycle.past) x.past = true;
      if (piece.basis === "conflict") x.conflicts++;
      if (!known(piece.value)) continue;
      matched = true;
      if (x.count === 0) {
        x.first = piece.cycle;
        x.cycles = 1;
      } else if (x.first !== piece.cycle) {
        sets ??= {};
        sets[k] ??= new Set([x.first]);
        sets[k].add(piece.cycle);
        x.cycles = sets[k].size;
      }
      x.count++;
      if (piece.basis === "local") x.local++;
      if (piece.basis === "previous") x.previous++;
      if (piece.cycle.current)
        x.currentValue = (x.currentValue ?? 0) + piece.value;
      x.value = (x.value ?? 0) + piece.value;
    }
    if (matched) stats.matched++;
  }
  for (const k of windows) if (stats[k].mixed) stats[k].value = null;
  return stats;
}

// Totals never combine tiers. A summary linked to a current snapshot
// prefers the current denominator even for a range straddling a reset.
export const scopedValue = (s) =>
  s.active && (s.past || s.mixed) ? s.currentValue : s.value;
export function scopeLabel(s) {
  if (s.mixed && !s.active) return "分套餐";
  if (s.active && (s.past || s.mixed)) return "本期";
  if (s.cycles > 1) return "累计";
  return s.past && !s.active ? "历史" : "";
}

export function portionText(p, precise = false) {
  if (!known(p)) return "—";
  if (!p) return "0%";
  const digits = precise ? 6 : p >= 100 ? 1 : p >= 1 ? 2 : p >= 0.1 ? 3 : 4;
  if (p < 10 ** -digits) return "<" + (10 ** -digits).toFixed(digits) + "%";
  return +p.toFixed(digits) + "%";
}
export function shareLine(stats) {
  if (!stats?.matched) return "";
  return windows
    .filter((k) => stats[k].count)
    .map((k) => {
      const s = stats[k];
      return (
        (k === "short" ? "5 小时" : "周") +
        " " +
        scopeLabel(s) +
        (scopedValue(s) >= 0.0001 ? "≈" : "") +
        (s.mixed && !s.active ? "" : portionText(scopedValue(s)))
      );
    })
    .join(" · ");
}
export function shareNotes(stats) {
  const text = [];
  for (const k of windows) {
    const s = stats[k];
    if (!s.eligible) continue;
    if (s.mixed) {
      text.push(
        names[k] +
          "额度 · 不同套餐分别估算" +
          (s.currentValue != null
            ? " · 本期约 " + portionText(s.currentValue)
            : ""),
      );
      continue;
    }
    const sources = s.previous
      ? s.previous === s.count
        ? "上周同档参考"
        : "多种折算依据"
      : s.local === s.count
        ? "本机校准"
        : s.local
          ? "本机校准与套餐参考"
          : "套餐参考";
    text.push(
      names[k] +
        "额度" +
        (s.count
          ? (s.cycles > 1
              ? " · 跨 " + s.cycles + " 期累计折合 "
              : " · 估计占 ") +
            portionText(s.value) +
            " · " +
            sources
          : s.conflicts
            ? " · 估算与余量不符，暂停显示"
            : " · 折算依据不足"),
    );
  }
  text.push(
    "已折算 " +
      stats.matched +
      " / " +
      stats.rows +
      " 笔。按完整额度计算，其他渠道和无法核实的用量未计入。",
  );
  return text.join("\n");
}

// A record may be valid for one window and unresolved for the other.
// Count exclusions once per row, even if both windows are missing.
export function auditPortion(rows, kind) {
  const reasons = { account: 0, period: 0, price: 0, conflict: 0, sample: 0 };
  let matched = 0;
  let first = null,
    last = null,
    cycle = null,
    mixed = false;
  for (const row of rows) {
    const b = row.bill;
    if (!b?.official) {
      reasons.account++;
      continue;
    }
    const p = b.portion?.[kind];
    if (!p?.cycle?.plan) {
      if (b.planUncertain) reasons.transition = (reasons.transition || 0) + 1;
      else reasons.period++;
      continue;
    }
    if (cycle && cycle !== p.cycle) mixed = true;
    cycle = p.cycle;
    if (reading(p.left)) {
      if (!first || p.t < first.t || (p.t === first.t && p.left < first.left))
        first = p;
      if (!last || p.t > last.t || (p.t === last.t && p.left < last.left))
        last = p;
    }
    if (known(p.value)) matched++;
    else if (p.basis === "conflict") reasons.conflict++;
    else if (!known(b.api)) reasons.price++;
    else reasons.sample++;
  }
  const span =
    !mixed && first && last && last.t > first.t && first.left >= last.left
      ? { from: first.t, to: last.t, start: first.left, end: last.left }
      : null;
  return {
    matched,
    reasons,
    missed: rows.length - matched,
    span,
    cycle: mixed ? null : cycle,
  };
}
