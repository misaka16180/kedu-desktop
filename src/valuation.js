// All amounts are USD until display. No subscription estimate enters scheduling.
export const plans = {
  plus: { name: "Plus", usd: 20 },
  prolite: { name: "Pro 100", usd: 100 },
  pro: { name: "Pro 200", usd: 200 },
  promax: { name: "Pro 500", usd: 500 },
};
export function tier(plan) {
  const s = String(plan || "")
    .toLowerCase()
    .replace(/[_ -]/g, "");
  const aliases = { pro100: "prolite", pro200: "pro", pro500: "promax" };
  return Object.hasOwn(plans, s)
    ? s
    : Object.hasOwn(aliases, s)
      ? aliases[s]
      : null;
}
import { baseline, basisOf } from "./benchmarks";
export { baseline };
import { rates } from "./pricelist";
export { rates };
export const compactModel = (m) => m?.split("/").pop() || "未记录";
export const longThreshold = 272000;
export function rateFor(m, i, single = true) {
  const slug = compactModel(m);
  if (!Object.hasOwn(rates, slug) || (!single && i > longThreshold))
    return null;
  const r = rates[slug];
  return i > longThreshold ? [r[0] * 2, r[1] * 2, r[2] * 1.5] : r;
}
export function price(m, i, c, o, w = 0, single = true) {
  const r = rateFor(m, i, single);
  if (
    !r ||
    c == null ||
    w ||
    ![i, c, o].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    c > i
  )
    return null;
  return ((i - c) * r[0] + c * r[1] + o * r[2]) / 1e6;
}
export function monthlyBase(m, plan) {
  const index = Object.keys(plans).indexOf(plan);
  const slug = compactModel(m);
  return index < 0 || !Object.hasOwn(baseline, slug)
    ? null
    : baseline[slug][index];
}
export function estimate(m, api, plan, fee) {
  const cap = monthlyBase(m, plan);
  return !cap || !Number.isFinite(api)
    ? null
    : (api * (fee ?? plans[plan].usd)) / cap;
}
// Compare an identical set of receipts for each tier. Missing model data
// must not be treated as zero or silently dropped for one plan.
export function comparePlans(events, mode = "all") {
  const entries = Object.entries(plans).map(([k, p]) => ({
    k,
    ...p,
    value: 0,
    local: 0,
    missing: 0,
  }));
  let count = 0,
    total = 0;
  for (const e of events) {
    const b = e.bill;
    if (
      !b.official ||
      (mode === "pending" && b.member != null) ||
      (mode === "priced" && b.member == null)
    )
      continue;
    total++;
    if (!Number.isFinite(b.api)) continue;
    const week = b.portion?.week;
    const measured =
      (week?.basis === "local" || week?.basis === "previous") &&
      Number.isFinite(week.value) &&
      week.cycle?.plan === b.plan &&
      Object.hasOwn(plans, b.plan);
    if (!measured && !entries.some((p) => monthlyBase(e[2], p.k))) continue;
    count++;
    for (const p of entries) {
      const value = estimate(e[2], b.api, p.k);
      if (value != null) p.value += value;
      else if (measured && p.k === b.plan) {
        p.value += ((week.value / 100) * p.usd * 12) / 52;
        p.local++;
      } else p.missing++;
    }
  }
  for (const p of entries) if (!count || p.missing) p.value = null;
  return { entries, count, total };
}
export function channel(m, provider) {
  if (m?.startsWith("ccs-") && m.includes("/")) return m.split("/")[0].slice(4);
  if (provider === "openai") return "OpenAI · 待核实";
  return !provider || provider === "custom" ? "渠道待核实" : provider;
}
export function subscription(q, paid, fx) {
  const plan = tier(q?.plan);
  const yuan =
    plan && Number.isFinite(paid) && paid > 0 && paid <= 100000 ? paid : null;
  return {
    plan,
    name:
      plans[plan]?.name ||
      { team: "Team", free: "Free", business: "Business", edu: "Edu" }[
        q?.plan
      ] ||
      null,
    fee: plan ? (yuan ? yuan / fx : plans[plan].usd) : null,
    yuan,
    fx,
    short: q?.short?.reset || null,
    week: q?.week?.reset || null,
    available:
      !!q &&
      !q.unavailable &&
      q.active?.length > 0 &&
      q.active.every((k) => q[k]?.reset > q.at),
  };
}
function samePeriod(limits, sub) {
  const [s, w] = limits;
  const aligned = (x, y) =>
    (!x && !y) || (x > 0 && y > 0 && Math.abs(x - y) <= 90);
  return sub.available && aligned(s, sub.short) && aligned(w, sub.week);
}
export function valueRow(e, meta, sub) {
  const [, id, m, i, c, o, , , single, w = 0, limits] = e;
  const raw = meta[id]?.[1],
    explicit = m?.startsWith("ccs-") && m.includes("/");
  const api = price(m, i, c, o, w, single);
  const rate = api == null ? null : rateFor(m, i, single);
  const saved = rate ? (c * (rate[0] - rate[1])) / 1e6 : null;
  const official = subscriptionReceipt(e, meta);
  const aligned = official && samePeriod(limits, sub);
  const exact = official && tier(limits[2]);
  const proof = official ? sub.findPeriod?.resolve?.(limits, e[0]) : null;
  const savedPlan = proof
    ? proof.plan
    : official && !limits[2]
      ? sub.findPeriod?.(limits, e[0])
      : null;
  const conflict =
    savedPlan === "conflict" ||
    (aligned && savedPlan && savedPlan !== sub.plan && !proof?.bounded);
  const plan =
    exact ||
    (official && !limits[2] && !conflict
      ? savedPlan || (aligned ? sub.plan : null)
      : null);
  const current = !!(aligned && plan && sub.plan === plan && !proof?.prior);
  const fee = plan
    ? current
      ? sub.fee
      : (sub.fees?.[plan] ?? plans[plan]?.usd)
    : null;
  const member = estimate(m, api, plan, fee);
  const provider = official ? "OpenAI 官方" : channel(m, raw);
  const evidence = !official
    ? explicit
      ? "模型含渠道前缀"
      : !single
        ? "累计增量，无法归到单次请求"
        : "缺少本次生成的订阅凭据"
    : (limits[0] ? "5 小时" : "") +
      (limits[0] && limits[1] ? " + " : "") +
      (limits[1] ? "周" : "") +
      "额度 · " +
      (exact
        ? "该笔记录含套餐"
        : conflict && !limits[2]
          ? "套餐变更时间无法核对，暂不折算"
          : proof?.bounded && plan
            ? "生成前后读数确认了当时的套餐"
            : current
              ? "重置时间与当前账号相符"
              : plan
                ? "与本机已核对的历史周期相符"
                : "历史套餐未确认");
  return {
    api,
    saved,
    official,
    current,
    plan,
    planUncertain: !!(!limits?.[2] && conflict),
    priorTier: !!proof?.prior,
    phase: proof?.phase || 0,
    fee,
    member,
    // A frozen receipt keeps the denominator that produced its displayed cost.
    monthlyEquivalent: member == null ? null : monthlyBase(m, plan),
    memberSource:
      member != null
        ? basisOf(compactModel(m), Object.keys(plans).indexOf(plan))
        : null,
    provider,
    evidence,
    long: !!rate && i > longThreshold,
  };
}
export function billTotal(list) {
  let officialCount = 0,
    matched = 0,
    member = 0,
    saved = 0,
    savings = 0,
    officialApi = 0,
    coveredApi = 0,
    pricedOfficial = 0;
  for (const v of list) {
    if (!v) continue;
    if (v.saved != null) {
      saved += v.saved;
      savings++;
    }
    if (!v.official) continue;
    officialCount++;
    if (v.api != null) {
      officialApi += v.api;
      pricedOfficial++;
    }
    if (v.member != null) {
      matched++;
      member += v.member;
      coveredApi += v.api;
    }
  }
  return {
    officialCount,
    matched,
    member: matched ? member : null,
    coveredApi: matched ? coveredApi : null,
    saved: savings ? saved : null,
    officialApi: pricedOfficial ? officialApi : null,
  };
}
// When the user opens CC Switch, require a unique match in both directions.
// No prices come back from the proxy into the independent Codex ledger.
function identity(e, proxy) {
  return [
    e[1],
    compactModel(e[2]),
    e[3],
    e[4],
    e[5],
    e[proxy ? 11 : 9] || 0,
  ].join("|");
}
export function reconcile(rows, events) {
  const byKey = new Map(),
    hits = new Map(),
    used = new Set(),
    duplicates = new Set();
  for (const e of events) {
    if (!e[8] || e[4] == null) continue;
    const key = identity(e, false);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(e);
  }
  for (const r of rows) {
    if (r[9] < 200 || r[9] >= 300 || !r[9] || !r[2]) continue;
    const list = byKey.get(identity(r, true));
    if (!list) continue;
    let hit = null;
    for (const e of list) {
      if (Math.abs(e[0] - r[0]) > 12) continue;
      if (hit) {
        hit = null;
        break;
      }
      hit = e;
    }
    if (hit?.bill?.official) {
      if (used.has(hit)) duplicates.add(hit);
      used.add(hit);
      if (r[14]) hits.set(r, hit);
    }
  }
  for (const [r, e] of hits) {
    if (duplicates.has(e)) hits.delete(r);
    else hits.set(r, e.bill);
  }
  return hits;
}
// A short allowance can reset several times during one weekly cycle.
// Keep the plan we actually observed with each set of reset times. No login IDs.
export function recordPeriods(old, sub, at) {
  const valid = (x) =>
    x &&
    Object.hasOwn(plans, x.plan) &&
    [x.short, x.week].every(
      (n) =>
        n === null || (Number.isSafeInteger(n) && n > 0 && n <= at + 8 * 86400),
    ) &&
    (x.short || x.week) > at - 31 * 86400;
  const rows = Array.isArray(old) ? old.filter(valid).slice(-191) : [];
  if (sub.plan && sub.available && valid(sub)) {
    const entry = { short: sub.short, week: sub.week, plan: sub.plan };
    if (
      !rows.some(
        (x) => x.plan === sub.plan && samePeriod([x.short, x.week], sub),
      )
    )
      rows.push(entry);
  }
  return rows;
}
function subscriptionReceipt(e, meta) {
  const [, id, m, , , , , , single, , limits] = e;
  const raw = meta[id]?.[1];
  return !!(
    single &&
    !(m?.startsWith("ccs-") && m.includes("/")) &&
    limits &&
    (limits[0] || limits[1]) &&
    (!raw || raw === "custom" || raw === "openai")
  );
}

// Resolve a missing plan only in its own combination of reset windows.
// The display can learn a change from the meter while hidden or from
// explicit per-generation evidence. No model names or multipliers infer a plan.
export function tracking(periods, events = [], meta = {}) {
  const buckets = new Map(),
    weeks = new Map();
  function locate(limits, create = false, index = buckets) {
    const minute = Math.floor((limits[0] || limits[1]) / 60);
    if (!Number.isSafeInteger(minute)) return null;
    let chosen = null,
      dist = Infinity;
    for (let i = minute - 2; i <= minute + 2; i++) {
      const list = index.get(i);
      if (!list) continue;
      for (const g of list) {
        if (!samePeriod(limits, g)) continue;
        const delta =
          Math.abs(limits[0] - g.short) + Math.abs(limits[1] - g.week);
        if (delta < dist) {
          chosen = g;
          dist = delta;
        }
      }
    }
    if (!chosen && create) {
      chosen = {
        available: true,
        short: limits[0],
        week: limits[1],
        tiers: new Set(),
        points: [],
      };
      if (!index.has(minute)) index.set(minute, []);
      index.get(minute).push(chosen);
    }
    return chosen;
  }
  function add(short, week, plan, t, observed = false) {
    if (!(short || week) || (!tier(plan) && plan !== "other")) return;
    if (
      [short, week].some(
        (r) => r != null && (!Number.isSafeInteger(r) || r <= 0),
      )
    )
      return;
    const g = locate([short, week], true);
    if (!g) return;
    plan = tier(plan) || "other";
    g.tiers.add(plan);
    if (observed) g.observed = true;
    if (
      Number.isSafeInteger(t) &&
      t > 0 &&
      (!short || short > t) &&
      (!week || week > t)
    )
      g.points.push({ t, plan });
  }
  for (const x of periods || []) {
    if (!x) continue;
    add(x.short, x.week, x.plan, x.first, true);
    if (x.last !== x.first) add(x.short, x.week, x.plan, x.last, true);
  }
  for (const e of events) {
    if (!e[10]?.[2] || !subscriptionReceipt(e, meta)) continue;
    const [s, w, plan] = e[10];
    if (
      (s && !(s > e[0] && s <= e[0] + 18180)) ||
      (w && !(w > e[0] && w <= e[0] + 604980))
    )
      continue;
    add(s, w, plan, e[0]);
  }
  // A weekly window can survive Plus → Pro → Plus even when the short
  // window disappeared or moved. Use that timeline only to split or
  // disqualify an attribution already supported by the exact window pair.
  for (const batch of buckets.values())
    for (const g of batch) {
      if (!g.week) continue;
      const w = locate([null, g.week], true, weeks);
      w.sources ??= [];
      w.sources.push(g);
      for (const name of g.tiers) w.tiers.add(name);
    }
  for (const batch of weeks.values())
    for (const w of batch) {
      if (w.sources.length <= 1 || w.tiers.size <= 1) continue;
      for (const g of w.sources) {
        g.timeline = w;
        for (const x of g.points) w.points.push({ ...x });
      }
    }
  for (const index of [buckets, weeks])
    for (const list of index.values())
      for (const group of list) {
        group.fallback =
          group.observed && group.tiers.size === 1
            ? tier([...group.tiers][0])
            : null;
        if (group.fallback) {
          group.points = [];
          continue;
        }
        // Collapse simultaneous observations. Two disagreeing readings at one
        // timestamp are an uncertain boundary, regardless of file order.
        const signals = [];
        for (const x of group.points.sort((a, b) => a.t - b.t)) {
          const last = signals.at(-1);
          if (last && last.t === x.t) {
            if (last.plan !== x.plan) last.plan = null;
          } else signals.push(x);
        }
        let previous = null,
          phase = 0;
        for (const x of signals) {
          if (x.plan && previous && x.plan !== previous) phase++;
          x.phase = phase;
          if (x.plan) previous = x.plan;
        }
        group.points = signals;
        group.phase = phase;
      }
  const anchored = (g, t) => {
    if (!g) return null;
    if (g.fallback) return { plan: g.fallback };
    if (!Number.isSafeInteger(t)) return { plan: "conflict" };
    const list = g.points;
    let lo = 0,
      hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (list[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    const after = list[lo],
      before = after?.t === t ? after : list[lo - 1];
    if (!before || !after || !tier(before.plan) || before.plan !== after.plan)
      return { plan: "conflict" };
    return {
      plan: before.plan,
      bounded: true,
      phase: before.phase,
      prior: before.phase !== g.phase,
    };
  };
  const resolve = (limits, t) => {
    const g = locate(limits);
    const entry = anchored(g, t);
    if (!entry || entry.plan === "conflict" || !g.timeline?.phase) return entry;
    const segment = anchored(g.timeline, t);
    return segment.plan === entry.plan ? segment : { plan: "conflict" };
  };
  const lookup = (limits, t) => resolve(limits, t)?.plan || null;
  lookup.resolve = resolve;
  return lookup;
}
