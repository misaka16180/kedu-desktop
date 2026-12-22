import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useApp, date, time, Tabs, pct, Hint } from "./core";
import { plans } from "./valuation";
import {
  rollup,
  auditPortion,
  portionText,
  shareNotes,
  shareLine,
  scopeLabel,
  scopedValue,
  names,
  windows,
} from "./shares";

const label = (k) => (k === "short" ? "5 小时" : "每周");
const tag = (k) => (k === "short" ? "5 小时额度" : "每周额度");
const amount = (s) =>
  s.mixed && !s.active
    ? "分套餐"
    : scopedValue(s) != null
      ? portionText(scopedValue(s))
      : s.conflicts
        ? "待核实"
        : "—";
const approx = (s) => (scopedValue(s) >= 0.0001 ? "≈" : "") + amount(s);
function shortScope(s, k) {
  const name = k === "week" ? "周" : "5 小时";
  if (s.active && (s.past || s.mixed)) return k === "week" ? "本周" : "本期";
  if (s.past && !s.active) return "历史" + name;
  return s.cycles > 1 ? "累计" + name : label(k);
}
function basis(s) {
  if (!s.count)
    return s.conflicts ? "估算与账号余量不符，待核实" : "缺少折算依据";
  if (s.mixed) return "各档额度分别核算";
  if (s.previous)
    return s.previous === s.count ? "上周同档参考" : "本机与上周参考";
  if (!s.local) return "套餐参考";
  return s.local === s.count ? "本机校准" : "校准与参考";
}
function coverage(s) {
  if (s.mixed) return s.active ? "仅本期" : "分套餐";
  if (s.past && !s.active && s.cycles < 2)
    return "历史 · " + (plans[s.tier]?.name || "当期套餐");
  return s.cycles > 1
    ? "跨 " + s.cycles + (s.active ? " 期 · 显示本期" : " 期累计折合")
    : s.count === s.eligible
      ? "占整期额度"
      : "部分记录可估算";
}

// The columns stay in one place whether one or both windows are reported.
export function ShareCell({ stats, bill, session = false }) {
  const q = stats || rollup([{ bill }]);
  const keys = windows.filter((k) => q[k].eligible);
  if (!keys.length)
    return (
      <span
        className="portionNone"
        data-help={bill?.evidence || "当前范围没有可核实的套餐额度记录"}
      >
        —
      </span>
    );
  return (
    <span
      className={"portionCell" + (session ? " listPortion" : "")}
      data-help={shareNotes(q)}
    >
      {keys.map((k) => (
        <span key={k} className={k}>
          <span>{shortScope(q[k], k)}</span>
          <b>{amount(q[k])}</b>
        </span>
      ))}
    </span>
  );
}

export function ShareInline({ stats }) {
  if (!stats?.matched) return null;
  return (
    <span className="portionInline" data-help={shareNotes(stats)}>
      {shareLine(stats)}
    </span>
  );
}

export function ShareDetail({
  stats,
  bill,
  title = "额度占比估算",
  report = false,
  headerOnly = false,
}) {
  const q = stats || rollup([{ bill }]);
  if (!q.official) return null;
  const keys = windows.filter((k) => q[k].eligible);
  if (!keys.length)
    return (
      <small>
        {q.uncertain
          ? "有 " +
            q.uncertain.toLocaleString() +
            " 笔生成处在套餐切换前后，尚无法确认所属档位。保留用量记录，暂不计算额度占比。"
          : "没有可核实的套餐和额度周期，暂不折算占比。"}
      </small>
    );
  const other =
    keys.length === 1 ? (keys[0] === "week" ? "short" : "week") : null;
  return (
    <section className="portionDetail" aria-label={title}>
      <div className="portionHead">
        <h3>{title}</h3>
        <Hint text="分母是该笔记录对应的完整 5 小时或每周额度。按模型，分别计算新增输入、缓存与输出的权重。同一笔可能同时占用两个周期，两项不能相加。" />
        <small>
          已折算 {q.matched.toLocaleString()} / {q.rows.toLocaleString()} 笔
        </small>
      </div>
      {!headerOnly && (
        <>
          <div className="portionFrames">
            {keys.map((k) => {
              const s = q[k],
                p = bill?.portion?.[k];
              return (
                <div key={k} className={"portionFrame " + k}>
                  <div>
                    <span>
                      {scopeLabel(s) === "本期"
                        ? "本期 · "
                        : s.past && !s.active
                          ? "历史 · "
                          : ""}
                      {tag(k)}
                    </span>
                    <strong
                      data-help={
                        s.mixed
                          ? shareNotes(q)
                          : scopedValue(s) != null
                            ? "估计占 " + portionText(scopedValue(s), true)
                            : s.conflicts
                              ? "估算超过同一周期的可核实用量，已暂停显示。"
                              : "此周期缺少可用单价或校准样本"
                      }
                    >
                      {s.conflicts && !s.count
                        ? "待核实"
                        : report
                          ? approx(s)
                          : amount(s)}
                    </strong>
                  </div>
                  {scopedValue(s) != null && !bill && !s.mixed && (
                    <span className="portionMeter" aria-hidden="true">
                      <i
                        style={{ width: Math.min(100, scopedValue(s)) + "%" }}
                      />
                    </span>
                  )}
                  <small>
                    {!bill && s.count > 0 && coverage(s) + " · "}
                    {basis(s)}
                    {p?.comparisons > 0
                      ? " · " + p.comparisons + " 组读数"
                      : ""}
                  </small>
                  {!report && s.eligible > s.count && (
                    <small>本周期有 {s.eligible - s.count} 笔未能计入</small>
                  )}
                  {p?.capacity > 0 && (
                    <small className="portionFormula">
                      ${bill.api.toFixed(6)} ÷ ${p.capacity.toFixed(2)}
                    </small>
                  )}
                </div>
              );
            })}
          </div>
          {other && !q[other].noPlan && (
            <small className="portionNote">
              记录中没有{other === "short" ? " 5 小时额度" : "周额度"}读数。
            </small>
          )}
          {bill && q.matched > 0 && (
            <small className="portionNote">
              单笔 API 等值 ÷ 整期 API
              等值。按记录的模型和缓存计权，金额仅作折算。
            </small>
          )}
          {keys.some((k) => q[k].mixed) ? (
            <small className="portionNote">
              套餐有变更，历史记录保留当时的折算标准。
            </small>
          ) : (
            keys.some((k) => q[k].cycles > 1 && !q[k].active) && (
              <small className="portionNote">
                跨期累计可以超过 100%，账号余量只反映本期。
              </small>
            )
          )}
        </>
      )}
    </section>
  );
}

function Ranking({ rows, kind, compare = false }) {
  const a = useApp(),
    [limit, limitTo] = useState(6),
    [expanded, expand] = useState(null);
  const items = useMemo(() => {
    const index = new Map();
    for (const row of rows) {
      if (row.bill?.portion?.[kind]?.value == null) continue;
      const id = Array.isArray(row) ? row[1] : row.id;
      if (!index.has(id)) index.set(id, []);
      index.get(id).push(row);
    }
    return Array.from(index, ([id, records]) => ({
      id,
      stats: rollup(records),
      records,
    })).sort((x, y) => y.stats[kind].value - x.stats[kind].value);
  }, [kind, rows]);
  const high = items[0]?.stats[kind].value || 0;
  const maximum =
    compare && high > 0 ? high : Math.max(100, Math.ceil(high / 100) * 100);
  return (
    <>
      <div className="portionRanks">
        {items.slice(0, limit).map(({ id, stats, records }) => {
          const name = a.ledger.meta[id]?.[0] || "未命名会话";
          const s = stats[kind],
            active = expanded === id;
          return (
            <div key={id}>
              <button
                type="button"
                className={kind}
                aria-expanded={active}
                onClick={() => expand(active ? null : id)}
                data-help={
                  name +
                  " · " +
                  s.count +
                  " 笔\n" +
                  tag(kind) +
                  "估算占比 " +
                  portionText(s.value, true) +
                  " · " +
                  basis(s)
                }
              >
                <ChevronRight />
                <span className="portionName">{name}</span>
                <b>{portionText(s.value)}</b>
                <span className="rankTrack">
                  <i style={{ width: (s.value * 100) / maximum + "%" }} />
                </span>
              </button>
              {active && (
                <RankDetail rows={records} kind={kind} stats={stats} />
              )}
            </div>
          );
        })}
      </div>
      {items.length > limit && (
        <button
          type="button"
          className="jump"
          onClick={() => limitTo((v) => v + 10)}
        >
          再看 {Math.min(items.length - limit, 10)} 个会话
        </button>
      )}
    </>
  );
}

function RankDetail({ rows, kind, stats }) {
  const s = stats[kind];
  let high = 0,
    input = 0,
    output = 0,
    cache = 0;
  for (const row of rows) {
    const native = Array.isArray(row),
      t = native ? row[0] : row.t;
    high = Math.max(high, t);
    input += native ? row[3] : row.i;
    cache += native ? row[4] : row.c;
    output += native ? row[5] : row.o;
  }
  const n = (v) => v.toLocaleString("zh-CN");
  return (
    <div className="portionSub">
      <small>
        {s.count} 笔 · {s.cycles} 期 · {basis(s)} · 最近一笔 {date(high, true)}
      </small>
      <small>
        新增输入 {n(input - cache)} · 缓存 {n(cache)} · 输出 {n(output)}
      </small>
    </div>
  );
}

const exclusionLabels = {
  account: "第三方或缺少本次套餐用量凭据",
  period: "套餐或额度周期无法核对",
  transition: "变更时间不明确，无法确认当时的套餐",
  price: "模型、价格或缓存信息不全",
  sample: "缺少适用的样本或校准读数",
  conflict: "估算与账号余量不符",
};
function ReportEvidence({ rows, kind, split }) {
  const { ledger, live, stale } = useApp();
  const { cycle, reasons, missed, span } = useMemo(
    () => auditPortion(rows, kind),
    [rows, kind],
  );
  const quota = live.quota,
    q = quota?.[kind];
  const account =
    !stale &&
    cycle?.current &&
    cycle.plan === ledger.sub.plan &&
    !quota?.unavailable &&
    quota?.active?.includes(kind) &&
    Number.isFinite(q?.left) &&
    q.left >= 0 &&
    q.left <= 100 &&
    q.reset > quota.at &&
    Math.abs(q.reset - cycle.reset) <= 90;
  if (!span && !account && !missed) return null;
  const windowName = kind === "week" ? "本周" : "本期 5 小时";
  return (
    <section className="portionEvidence" aria-label="额度核对">
      {account && (
        <div
          className="accountCheck"
          data-help={
            "账号报告的整期用量，包含其他设备或共享用量。更新于 " +
            date(quota.at, true) +
            "。额外额度余额单独计算。"
          }
        >
          <span>
            账号{windowName}已用 <b>{pct(100 - q.left)}</b>
          </span>
          <span>
            剩余 <b>{pct(q.left)}</b>
          </span>
        </div>
      )}
      {account &&
        q.left === 100 &&
        rows.some((r) => r.bill?.portion?.[kind]?.value > 0) && (
          <small>账号余量按整数显示，少量消耗暂时看不出变化。</small>
        )}
      {account && split && (
        <small>账号已用可能包含换档前的消耗。下方仅列出所选档位。</small>
      )}
      {span && (
        <div
          className="rangeCheck"
          data-help="这两次账号余量读数来自所选记录的首尾，可能包含其他设备和共享用量。读数会取整，覆盖时间可能短于筛选时段。"
        >
          <span>
            余量对照{" "}
            <b>
              {pct(span.start)} → {pct(span.end)}
            </b>
          </span>
          <span>
            {date(span.from)} 至 {date(span.to)}
          </span>
        </div>
      )}
      {missed > 0 && (
        <details className="excludedPortions">
          <summary>
            本机有 {missed.toLocaleString()} 笔未计入
            {kind === "week" ? "周" : " 5 小时"}额度估算
          </summary>
          {Object.entries(reasons)
            .filter(([, n]) => n)
            .map(([k, n]) => (
              <div key={k}>
                <span>{exclusionLabels[k]}</span>
                <b>{n.toLocaleString()} 笔</b>
              </div>
            ))}
        </details>
      )}
    </section>
  );
}

function Breakdown({ rows: snapshot, title, liveHome }) {
  const { ledger } = useApp();
  const rows = liveHome ? ledger.events : snapshot;
  const summary = useMemo(() => rollup(rows), [rows]);
  const options = windows.filter((k) => summary[k].eligible);
  const [wanted, select] = useState(
    options.includes("week") ? "week" : options[0],
  );
  const key = options.includes(wanted)
    ? wanted
    : options.includes("week")
      ? "week"
      : options[0];
  const [choice, filter] = useState(null);
  const periods = useMemo(() => {
    const groups = new Map();
    for (const row of rows) {
      const p = row.bill?.portion?.[key];
      if (!p?.cycle?.plan) continue;
      if (!groups.has(p.cycle)) groups.set(p.cycle, []);
      groups.get(p.cycle).push(row);
    }
    return Array.from(groups).sort(
      ([x], [y]) =>
        Number(y.current) - Number(x.current) ||
        y.lastAt - x.lastAt ||
        y.reset - x.reset ||
        y.part - x.part,
    );
  }, [key, rows]);
  const mixed = summary[key]?.mixed;
  const cards = key === "week" && periods.length > 1 && periods.length <= 3;
  const match =
    choice && choice !== "all"
      ? periods.findIndex(
          ([cycle]) =>
            cycle.plan === choice.plan &&
            cycle.phase === choice.phase &&
            cycle.part === choice.part &&
            cycle.parts === choice.parts &&
            Math.abs(cycle.reset - choice.reset) <= 90,
        )
      : -1;
  const chosen =
    periods.length < 2 || (choice === "all" && !mixed && !cards)
      ? -1
      : match >= 0
        ? match
        : 0;
  const items = chosen < 0 ? rows : periods[chosen][1];
  const notGrouped = useMemo(
    () =>
      periods.length > 1
        ? rows.filter((row) => !row.bill?.portion?.[key]?.cycle?.plan)
        : [],
    [key, periods, rows],
  );
  const missing = useMemo(
    () => auditPortion(notGrouped, key),
    [notGrouped, key],
  );
  const bothTiers = !!(
    mixed &&
    periods.some(
      ([cycle]) =>
        cycle.current &&
        periods.some(
          ([old]) =>
            old.plan !== cycle.plan && Math.abs(old.reset - cycle.reset) <= 90,
        ),
    )
  );
  const identity = (cycle) =>
    [key, cycle?.plan, cycle?.reset, cycle?.phase, cycle?.part].join("-");
  const status = (c) => (c.current ? "本期" : c.past ? "历史" : "记录");
  const segment = (c) => (c.parts > 1 ? " · 第 " + c.part + " 段" : "");
  const titleOf = (c) => plans[c.plan]?.name || "套餐";
  const labelFor = (c, records) => {
    if (!bothTiers && c.parts === 1) return date(c.reset) + " 重置";
    let low = Infinity,
      high = 0;
    for (const r of records) {
      const t = r.bill.portion[key].t;
      low = Math.min(low, t);
      high = Math.max(high, t);
    }
    const start = date(low);
    if (low === high) return start;
    return (
      start +
      " – " +
      (new Date(low * 1000).toDateString() ===
      new Date(high * 1000).toDateString()
        ? time(high)
        : date(high))
    );
  };
  const cardStats = useMemo(
    () => (cards ? periods.map(([, list]) => rollup(list)[key]) : []),
    [periods, cards, key],
  );
  const visible = useMemo(
    () => (chosen < 0 ? summary : rollup(items)),
    [summary, chosen, items],
  );
  return (
    <div className="stack portionReport">
      <ShareDetail
        report
        headerOnly={cards}
        title={title + " · 本机额度占比估算"}
        stats={summary}
      />
      {liveHome && ledger.data?.backfill && (
        <small role="status" className="portionPending">
          正在补齐本机记录，估算会自动更新。
        </small>
      )}
      {options.length > 0 && (
        <>
          {options.length > 1 && (
            <div className="portionHead">
              <h3>按周期核对</h3>
              <Tabs
                label="选择额度周期"
                value={key}
                list={options.map((k) => [
                  k,
                  names[k] +
                    (summary[k].past && !summary[k].active ? " · 历史" : ""),
                ])}
                onChange={(k) => {
                  select(k);
                  filter(null);
                }}
              />
            </div>
          )}
          {periods.length === 1 && periods[0][0].past && (
            <small className="historicalCycle">
              {titleOf(periods[0][0])} · {date(periods[0][0].reset)} 重置
              {segment(periods[0][0])} · 所选范围内仅有历史记录
            </small>
          )}
          {cards ? (
            <div className="periodCompare">
              <div className="portionHead">
                <h3>{mixed ? "分套餐查看周额度" : "分期查看周额度"}</h3>
                <small>
                  {mixed ? "不同档位的占比分别计算" : "选择一期查看会话明细"}
                </small>
              </div>
              <div className="periodCards" role="group" aria-label="周额度分期">
                {periods.map(([cycle], i) => {
                  const info = cardStats[i];
                  return (
                    <button
                      type="button"
                      key={identity(cycle)}
                      aria-pressed={chosen === i}
                      onClick={() => filter(cycle.current ? null : cycle)}
                      data-help={
                        date(cycle.reset, true) +
                        " 重置 · " +
                        info.eligible +
                        " 笔记录" +
                        segment(cycle)
                      }
                    >
                      <span>
                        <b>{titleOf(cycle)}</b>
                        <em>{status(cycle)}</em>
                      </span>
                      <strong>{approx(info)}</strong>
                      <small>{labelFor(cycle, periods[i][1])}</small>
                    </button>
                  );
                })}
              </div>
              <small>
                {titleOf(periods[chosen][0])} ·{" "}
                {visible[key].count.toLocaleString()} 笔计入 ·{" "}
                {basis(visible[key])}
                {bothTiers
                  ? " · " + date(periods[chosen][0].reset) + " 重置"
                  : ""}
              </small>
            </div>
          ) : (
            periods.length > 1 && (
              <div className="portionFilter">
                <select
                  aria-label="按重置时间筛选"
                  value={chosen < 0 ? "all" : chosen}
                  onChange={(e) =>
                    filter(
                      e.target.value === "all"
                        ? "all"
                        : periods[Number(e.target.value)]?.[0],
                    )
                  }
                >
                  {!mixed && (
                    <option value="all">
                      全部 {periods.length} 期 · 累计折合
                    </option>
                  )}
                  {periods.map(([cycle], i) => (
                    <option key={i} value={i}>
                      {status(cycle)} · {titleOf(cycle)} · {date(cycle.reset)}{" "}
                      重置{segment(cycle)}
                    </option>
                  ))}
                </select>
                <b>{approx(visible[key])}</b>
              </div>
            )
          )}
          {chosen >= 0 && notGrouped.length > 0 && (
            <details className="excludedPortions unassigned">
              <summary>
                {notGrouped.length.toLocaleString()} 笔未归入任何
                {key === "week" ? "周" : " 5 小时"}额度周期
              </summary>
              {Object.entries(missing.reasons)
                .filter(([, n]) => n)
                .map(([reason, n]) => (
                  <div key={reason}>
                    <span>{exclusionLabels[reason]}</span>
                    <b>{n.toLocaleString()} 笔</b>
                  </div>
                ))}
            </details>
          )}
          <ReportEvidence
            kind={key}
            split={bothTiers}
            rows={items}
            key={"evidence" + key + String(chosen)}
          />
          {visible[key]?.count > 0 && (
            <>
              <div className="portionHead">
                <h3>按会话查看</h3>
                <small>
                  {visible[key].cycles > 1 ? "跨期累计" : "数值占整期额度"} ·
                  条长对比会话用量
                </small>
              </div>
              <Ranking
                compare
                kind={key}
                rows={items}
                key={identity(periods[chosen]?.[0])}
              />
            </>
          )}
        </>
      )}
      <small>账号用量可能包含其他设备。本机估算不参与自动续跑。</small>
    </div>
  );
}

export function ShareTrigger({ rows, stats, title, liveHome = false }) {
  const a = useApp();
  const q = useMemo(() => stats || rollup(rows), [rows, stats]);
  if (!q.official) return null;
  const present = windows.filter((k) => q[k].eligible);
  const current = present.filter((k) => q[k].active);
  const keys = current.length ? current : present;
  const historical =
    keys.length && keys.every((k) => q[k].past && !q[k].active);
  const multi = keys.some((k) => q[k].cycles > 1 && !q[k].active);
  const caption = keys.some((k) => q[k].mixed && !q[k].active)
    ? "按套餐查看"
    : historical
      ? "历史占比"
      : keys.some((k) => q[k].past && q[k].active)
        ? keys.length === 1 && keys[0] === "week"
          ? "占本周额度"
          : "本期占比"
        : multi
          ? "累计折合"
          : keys.length === 1
            ? keys[0] === "short"
              ? "占 5 小时额度"
              : "占周额度"
            : "额度占比";
  return (
    <button
      type="button"
      className="portionTrigger"
      data-help={shareNotes(q) + "\n点击查看会话占比和分期明细。"}
      onClick={() =>
        a.modal(
          "额度占比",
          <Breakdown rows={rows} title={title} liveHome={liveHome} />,
          { live: liveHome },
        )
      }
    >
      <span>{caption}</span>
      {keys.length ? (
        keys.map((k) => (
          <span key={k} className={k}>
            {(keys.length > 1 || multi) && <span>{label(k)}</span>}
            <b>{approx(q[k])}</b>
          </span>
        ))
      ) : (
        <span>待核实</span>
      )}
      <ChevronRight />
    </button>
  );
}

export function WindowUsed({ kind, left, reset }) {
  const { ledger: l, live, stale } = useApp();
  const { records, recent, stats } = useMemo(() => {
    const records =
      reset && l.data
        ? l.data.events.filter(
            (e) =>
              e.bill?.plan === l.sub.plan &&
              e.bill?.portion?.[kind]?.cycle?.current &&
              Math.abs((e[10]?.[kind === "short" ? 0 : 1] || 0) - reset) <= 90,
          )
        : [];
    const recent =
      kind === "week" && !live.quota.active?.includes("short")
        ? rollup(records.filter((e) => e[0] > l.at - 18000 && e[0] <= l.at))
            .week
        : null;
    return { records, recent, stats: rollup(records)[kind] };
  }, [l.at, l.data, reset, kind, l.sub.plan, live.quota.active]);
  if (!Number.isFinite(left) || !reset || stale) return null;
  return (
    <div className="usedLine">
      <span data-help="套餐已用按 100% 减去账号剩余百分比计算。额外额度余额单独计算，余额为 0 时仍可使用剩余的套餐用量。">
        本期已用 <b>{pct(100 - left)}</b>
      </span>
      {recent?.count > 0 && (
        <span data-help="最近 5 小时内，符合本周额度周期的本机用量占完整周额度的估算比例。账号未提供单独的 5 小时额度。">
          近 5 小时占周额度 <b>{approx(recent)}</b>
        </span>
      )}
      {stats.conflicts > 0 && (
        <small className="portionWarning">
          有 {stats.conflicts.toLocaleString()}{" "}
          笔估算与账号余量不符，已从占比中排除。
        </small>
      )}
      {stats.count > 0 && (
        <details className="projectionDetails currentBreakdown">
          <summary>本期会话占比 · 本机估算 {approx(stats)}</summary>
          <Ranking rows={records} kind={kind} />
          <small>
            按本期完整额度估算，仅统计本机可核实的{" "}
            {stats.count.toLocaleString()}{" "}
            笔。其他设备、缺失记录和读数取整都会造成差异。
          </small>
        </details>
      )}
    </div>
  );
}
