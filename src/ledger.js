import { attachShares, rollup } from "./shares";
import { plans, recordPeriods, tracking } from "./valuation";
import { useEffect, useRef, useState, useMemo } from "react";
import { rpc, now } from "./core";
export const analysisPages = [
  "home",
  "realtime",
  "requests",
  "hours",
  "sessions",
  "models",
  "mini",
];
export const spans = {
  hour: "近 60 分钟",
  five: "近 5 小时",
  today: "今天",
  day: "近 24 小时",
  week: "近 7 天",
  month: "近 30 天",
};
export function since(span, t) {
  if (span === "today") {
    const d = new Date(t * 1000);
    d.setHours(0, 0, 0, 0);
    return d.getTime() / 1000;
  }
  return (
    t -
    ({ hour: 3600, five: 18000, day: 86400, week: 604800, month: 2592000 }[
      span
    ] || 86400)
  );
}
export const fmt = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : "—";
export const short = (n) =>
  !Number.isFinite(n)
    ? "—"
    : n >= 1e9
      ? (n / 1e9).toFixed(2) + "B"
      : n >= 1e6
        ? (n / 1e6).toFixed(2) + "M"
        : n >= 1000
          ? (n / 1000).toFixed(1) + "K"
          : fmt(n);
export const percent = (n) =>
  Number.isFinite(n) ? +(n * 100).toFixed(1) + "%" : "—";
import { billTotal, price, subscription, valueRow, tier } from "./valuation";
export { compactModel, price, channel, rates } from "./valuation";
export const routes = {
  local: "本机代理",
  official: "官方地址",
  other: "其他地址",
};
export function amount(n, fx = 0) {
  if (!Number.isFinite(n)) return "—";
  const value = n * (fx || 1);
  return (
    (fx ? "¥" : "$") + (value > 0 && value < 0.01 ? "<0.01" : value.toFixed(2))
  );
}
export function group(rows, getKey) {
  const g = new Map();
  for (const e of rows) {
    const k = getKey(e);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(e);
  }
  return Array.from(g, ([key, events]) => ({
    key,
    events,
    ...sum(events),
  })).sort((a, b) => b.total - a.total);
}
export function sum(rows) {
  let input = 0,
    output = 0,
    cached = 0,
    missing = 0,
    cost = 0,
    priced = 0,
    unknown = 0,
    last = 0;
  for (const row of rows) {
    const [t, , m, i, c, o] = row;
    last = Math.max(last, t);
    input += i;
    output += o;
    cached += c || 0;
    if (c == null) unknown++;
    const n = row.bill ? row.bill.api : price(m, i, c, o, row[9], row[8]);
    if (n == null) missing++;
    else {
      cost += n;
      priced++;
    }
  }
  return {
    ...billTotal(rows.map((r) => r.bill)),
    shares: rollup(rows),
    input,
    output,
    total: input + output,
    cached,
    missing,
    cost: priced ? cost : null,
    rate: input && !unknown ? cached / input : null,
    count: rows.length,
    last,
    unknown,
  };
}
export function useLedger(page, scope, hidden, refreshKey, quota) {
  const [value, put] = useState(null),
    [error, fail] = useState(""),
    [busy, load] = useState(false);
  const [span, range] = useState("today"),
    [fx, setFx] = useState(Number(localStorage.keduFX ?? "6.80") || 0),
    [quote, setQuote] = useState(Number(localStorage.keduLastFX) || 6.8),
    [revision, revise] = useState(0);
  const ref = useRef({ at: 0 }),
    active = analysisPages.includes(page) || page === "usage",
    fast = ["home", "mini", "realtime", "requests"].includes(page);
  useEffect(() => {
    if (!active || !scope || hidden) return;
    let done = false,
      timer;
    function next(ms) {
      clearTimeout(timer);
      timer = setTimeout(read, ms);
    }
    async function read() {
      if (done || document.hidden) return;
      const r = ref.current;
      if (r.running) {
        next(250);
        return;
      }
      const pulse =
        (fast || r.more) &&
        r.scope === scope &&
        r.key === refreshKey &&
        now() - r.at < 15 &&
        !r.retry;
      if (!pulse) load(true);
      r.running = true;
      try {
        const fresh = await rpc("plan", pulse ? "pulse" : "ledger", { scope });
        if (done || fresh.scope !== scope) return;
        if (fresh.stale) {
          r.retry = true;
          fail("正在重新核对当前账号，已暂停本机用量更新。");
          return;
        }
        if (fresh.same) {
          fail("");
          return;
        }
        if (!pulse) r.at = now();
        r.retry = false;
        r.scope = scope;
        r.key = refreshKey;
        r.more = fresh.backfill;
        put(fresh);
        fail("");
      } catch (e) {
        if (!done) {
          r.retry = true;
          fail(e.message);
        }
      } finally {
        r.running = false;
        if (!done) {
          load(false);
          next(r.retry ? 5000 : r.more ? 80 : fast ? 1500 : 15000);
        }
      }
    }
    function wake() {
      if (!document.hidden) next(50);
    }
    const r = ref.current;
    next(
      r.scope === scope && r.key === refreshKey && !r.more
        ? fast
          ? 50
          : Math.max(0, 15000 - (now() - r.at) * 1000)
        : 0,
    );
    document.addEventListener("visibilitychange", wake);
    return () => {
      done = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [active, fast, scope, hidden, refreshKey]);
  useEffect(() => {
    put((current) => (current?.scope === scope ? current : null));
    fail("");
  }, [scope]);
  const raw = value?.scope === scope ? value : null;
  const plan = tier(quota?.plan);
  const feeKey =
    raw?.profile && plan ? "kedu.monthly." + raw.profile + "." + plan : null;
  const paid = useMemo(
    () => (feeKey ? Number(localStorage.getItem(feeKey)) : null),
    [feeKey, revision],
  );
  const profile = subscription(quota, paid, fx || quote);
  const periodsKey = raw?.profile ? "kedu.allowance." + raw.profile : null;
  const periods = useMemo(() => {
    if (!periodsKey) return [];
    let old = [];
    try {
      old = JSON.parse(localStorage.getItem(periodsKey) || "[]");
    } catch {}
    return recordPeriods(old, profile, now());
  }, [periodsKey, plan, profile.available, profile.short, profile.week]);
  useEffect(() => {
    if (!periodsKey) return;
    try {
      const encoded = JSON.stringify(periods);
      if (encoded !== localStorage.getItem(periodsKey))
        localStorage.setItem(periodsKey, encoded);
    } catch {}
  }, [periodsKey, periods]);
  // Keep custom fees keyed to both account and tier. A change of plan
  // must not silently reprice past usage with the newly selected fee.
  const fees = useMemo(() => {
    const entries = {};
    if (raw?.profile) {
      for (const id of Object.keys(plans)) {
        const yuan = Number(
          localStorage.getItem("kedu.monthly." + raw.profile + "." + id),
        );
        if (Number.isFinite(yuan) && yuan > 0 && yuan <= 100000)
          entries[id] = yuan / profile.fx;
      }
    }
    return entries;
  }, [raw?.profile, profile.fx, revision, plan]);
  const sub = useMemo(() => {
    const confirmed = Array.isArray(quota?.planPeriods)
      ? quota.planPeriods
      : [];
    const evidence = [...periods, ...confirmed];
    if (profile.available && quota?.at && (profile.short || profile.week)) {
      evidence.push({
        short: profile.short,
        week: profile.week,
        plan: plan || "other",
        first: quota.at,
        last: quota.at,
      });
    }
    return {
      ...profile,
      fees,
      findPeriod: tracking(evidence, raw?.events, raw?.meta),
    };
  }, [
    raw,
    quota,
    periods,
    fees,
    plan,
    profile.name,
    profile.yuan,
    profile.available,
    profile.fx,
    profile.short,
    profile.week,
  ]);
  const data = useMemo(
    () =>
      raw
        ? {
            ...raw,
            events: attachShares(
              raw.events.map((e) =>
                Object.assign(e.slice(), { bill: valueRow(e, raw.meta, sub) }),
              ),
              quota,
            ),
          }
        : null,
    [raw, sub, quota],
  );

  const filtered = useMemo(() => {
    const at = data?.at || now(),
      from = since(span, at);
    const events = (data?.events || []).filter((e) => e[0] >= from);
    const http = (data?.http || []).filter((e) => e[0] >= from);
    return {
      events,
      http,
      at,
      from,
      meta: data?.meta || {},
      total: sum(events),
    };
  }, [data, span]);
  return {
    ...filtered,
    fast,
    data,
    error,
    busy,
    span,
    range,
    fx,
    sub,
    feeKey,
    refreshPricing() {
      revise((n) => n + 1);
    },
    setFee(yuan) {
      if (!feeKey) return;
      if (yuan == null) localStorage.removeItem(feeKey);
      else if (Number.isFinite(yuan) && yuan > 0 && yuan <= 100000)
        localStorage.setItem(feeKey, String(yuan));
      revise((n) => n + 1);
    },
    money: (n) => amount(n, fx),
    currency(n) {
      if (!Number.isFinite(n) || n < 0 || n >= 100) return;
      if (n > 0) {
        localStorage.keduLastFX = String(n);
        setQuote(n);
      }
      localStorage.keduFX = String(n);
      setFx(n);
    },
  };
}
