import { RadarPanel } from "./radar";
import { WindowUsed } from "./portion";
import { useState, useRef, useEffect, useMemo } from "react";
import { lastMinute } from "./outlook";
import { ChevronRight, Activity, Clock3, LoaderCircle } from "lucide-react";
import {
  Button,
  Entry,
  Select,
  KV,
  Tabs,
  Hint,
  Empty,
  Load,
  ErrorBox,
  useApp,
  useLoad,
  useTick,
  fmt,
  pct,
  time,
  date,
  duration,
  model,
  SearchBox,
} from "./core";
const names = { short: "5 小时", week: "每周" };
export const windows = (q) =>
  q?.active?.length ? q.active : Object.keys(names);
export const windowName = (k) => names[k];
function QuotaState() {
  const a = useApp(),
    q = a.live.quota;
  const plan = a.ledger?.sub?.name || "";
  if (q.unavailable === "loading" && !a.stale)
    return (
      <small className="reading">
        <LoaderCircle className="spin" /> 正在读取可用额度
      </small>
    );
  if (q.unavailable === "api") return <small>API 渠道 · 无套餐用量读数</small>;
  if (a.stale || q.unavailable)
    return <small className="warnText">连接待恢复 · 自动重试</small>;
  const limited = q.blocked || q.allowed === false;
  return (
    <small className={limited ? "warnText" : ""}>
      {plan && plan + " · "}
      {windows(q).length === 1
        ? "仅" + (windows(q)[0] === "week" ? "周额度" : "5 小时额度")
        : "5 小时和每周用量"}
      {limited ? " · 服务端限制中" : ""}
    </small>
  );
}
const labels = {
  unknown: "尚无连续读数",
  empty: "本期额度已用完",
  idle: "近期消耗已放缓",
  flat: "未观察到消耗",
  warming: "正在积累样本",
  sparse: "只观察到一次下降",
};
export function runtimeText(seconds, weak = false) {
  if (seconds < 60) return "不足 1 分钟";
  let m = Math.round(seconds / 60);
  if (weak && m >= 360) m = Math.round(m / 60) * 60;
  else if (weak && m >= 60) m = Math.round(m / 10) * 10;
  else if (weak && m >= 10) m = Math.round(m / 5) * 5;
  if (m > 72 * 60) return duration(m * 60);
  const h = Math.floor(m / 60);
  return [h ? h + " 小时" : "", m % 60 ? (m % 60) + " 分钟" : ""]
    .filter(Boolean)
    .join(" ");
}
export function describe(a, k, at) {
  const { quota: q, usage } = a.live,
    t = a.forecast?.[k] ?? usage?.[k] ?? {},
    w = q[k] || {},
    left = w.left,
    reset = w.reset;
  if (a.stale || at - q.at > Math.max(75, a.period * 2 + 10) || at < q.at - 10)
    return { title: "上次读数 · 等待自动更新", left, warn: true };
  if (q.unavailable === "loading") return { title: "正在读取额度" };
  if (w.state === "absent") return { title: "当前账号未提供此周期" };
  if (q.unavailable === "api") return { title: "本渠道无套餐用量读数" };
  if (q.unavailable || !Number.isFinite(left)) return { title: "额度暂不可用" };
  if (!reset || reset <= at) return { title: "等待重置后的快照" };
  if (q.allowed !== true || q.blocked)
    return { title: "服务端限制中", warn: true, left, reset, points: t.points };
  let title = labels[t.state] || "暂时无法估算";
  const rate = t.rate > 0 && t.fitSeconds && !t.majorStep ? t.rate : null;
  if (t.majorStep) title = "刚有大额消耗，等待确认";
  else if (rate) {
    if (t.state === "reset")
      title = t.weak ? "暂未见提前耗尽风险" : "预计可用到重置";
    else if (t.state === "border") title = "可能在重置前后用完";
    else if (t.eta && t.eta <= at) title = "接近耗尽，等待新读数";
    else if (t.limitedBy === "week") title = "每周额度可能先用完";
    else if (t.limitedBy === "short")
      title =
        t.waitAdjusted == null
          ? "计入等待或可用到重置"
          : "含等待约 " + duration(t.waitAdjusted - at) + " 用完";
    else if (t.weak && !t.late) title = "消耗波动大，可能提前用完";
    else if (t.eta)
      title = (t.weak ? "粗估剩余 " : "预计剩余 ") + duration(t.eta - at);
  }
  const floor = a.live.rules?.[k === "week" ? "minWeek" : "minShort"] || 0;
  const until = rate ? q.at + (left * 3600) / rate : null;
  const gate = rate ? q.at + ((left - floor) * 3600) / rate : null;
  const runtime =
    !rate || q.blocked || q.allowed === false || left <= 0
      ? null
      : until <= at
        ? "即将耗尽，等待读数"
        : until >= reset
          ? t.state === "border"
            ? "可能用到重置"
            : "预计可用到重置"
          : (t.weak ? "粗估可用 " : "预计可用 ") +
            runtimeText(until - at, t.weak);
  const toFloor =
    runtime && gate > at && gate < reset && floor > 0
      ? "约 " + runtimeText(gate - at, t.weak) + "后到 " + floor + "%"
      : null;
  return {
    title,
    runtime,
    toFloor,
    until,
    rate,
    left,
    reset,
    warn: left <= 10 || t.state === "depletes" || t.state === "border",
    points: t.points || [],
    t,
  };
}
function historyGeometry(points, interactive) {
  if (!points || points.length < 2) return null;
  const start = points[0],
    end = points.at(-1);
  const range = Math.max(1, end[0] - start[0]);
  const readings = points.map((p) => p[1]);
  const highest = Math.max(...readings),
    lowest = Math.min(...readings);
  const hi = interactive
    ? Math.min(100, Math.max(10, Math.ceil((highest + 0.01) / 5) * 5))
    : 100;
  const lo = interactive
    ? Math.max(0, Math.min(hi - 10, Math.floor((lowest - 0.01) / 5) * 5))
    : 0;
  const coords = points.map(([t, v]) => [
    (400 * (t - start[0])) / range,
    4 + (72 * (hi - v)) / (hi - lo),
  ]);
  const path = "M" + coords.map((x) => x.join(",")).join(" L");
  return { start, end, range, hi, lo, coords, path };
}
function Spark({ points, interactive = false }) {
  const [hover, set] = useState(null),
    svg = useRef();
  // The curve changes only on new readings. Moving the pointer needs
  // just a binary search and a cursor, even with a full day of readings.
  const geometry = useMemo(
    () => historyGeometry(points, interactive),
    [points, interactive],
  );
  if (!geometry) return null;
  const { start, end, range, hi, lo, coords, path } = geometry;
  const closest = (t) => {
    let a = 0,
      b = points.length - 1;
    while (a < b) {
      const mid = (a + b) >>> 1;
      if (points[mid][0] < t) a = mid + 1;
      else b = mid;
    }
    return a > 0 && t - points[a - 1][0] <= points[a][0] - t ? a - 1 : a;
  };
  const i = hover == null ? points.length - 1 : closest(hover);
  const point = points[i];
  const sameDay =
    new Date(start[0] * 1000).toDateString() ===
    new Date(end[0] * 1000).toDateString();
  const label = (p) => (sameDay ? time(p[0]) : date(p[0])) + " · " + pct(p[1]);
  function move(e) {
    const r = svg.current.getBoundingClientRect();
    set(
      points[closest(start[0] + (range * (e.clientX - r.left)) / r.width)][0],
    );
  }
  function key(e) {
    if (
      !interactive ||
      !["Home", "End", "Escape", "ArrowLeft", "ArrowRight"].includes(e.key)
    )
      return;
    e.preventDefault();
    const n =
      e.key === "Home"
        ? 0
        : e.key === "End" || e.key === "Escape"
          ? points.length - 1
          : Math.min(
              points.length - 1,
              Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1)),
            );
    set(points[n][0]);
  }
  return (
    <div className={"spark quotaHistory" + (interactive ? " large" : "")}>
      {interactive && (
        <div className="row spread wrap">
          <b>
            {date(point[0], true)} · {pct(point[1])}
          </b>
          <small>移动鼠标或按 ← → 查读数</small>
        </div>
      )}
      <div className="historyBody">
        <div className="historyMarks">
          <span>{hi}%</span>
          {interactive && <span>{(hi + lo) / 2}%</span>}
          <span>{lo}%</span>
        </div>
        <svg
          ref={svg}
          viewBox="0 0 400 80"
          preserveAspectRatio="none"
          onPointerMove={interactive ? move : undefined}
          onPointerLeave={() => set(null)}
          onBlur={() => set(null)}
          tabIndex={interactive ? 0 : undefined}
          role={interactive ? "slider" : "img"}
          aria-label={"套餐余量变化 " + label(start) + " 至 " + label(end)}
          aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? points.length - 1 : undefined}
          aria-valuenow={interactive ? i : undefined}
          aria-valuetext={
            interactive ? date(point[0], true) + " " + pct(point[1]) : undefined
          }
          onKeyDown={key}
        >
          {[4, 40, 76].map((y) => (
            <path key={y} className="guideGrid" d={"M0 " + y + "H400"} />
          ))}
          <path d={path + " L400,76 H0Z"} fill="currentColor" opacity=".08" />
          <path
            d={path}
            stroke="currentColor"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            fill="none"
            strokeWidth="2"
          />
          {interactive && (
            <line
              x1={coords[i][0]}
              x2={coords[i][0]}
              y1="0"
              y2="80"
              stroke="currentColor"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="3 3"
            />
          )}
        </svg>
      </div>
      <div className="axis">
        <span>{label(start)}</span>
        <span>{label(end)}</span>
      </div>
    </div>
  );
}
export function basisName(t) {
  return (
    {
      combined: "实测校准",
      history: "历史读数",
      one: "单次粗估",
      reference: "参考粗估",
      calibrated: "本期校准",
      previous: "上周参考",
      meter: "实测趋势",
    }[t?.basis] || "实测趋势"
  );
}
export function speedText(v) {
  return v > 0 && v < 0.01 ? "<0.01%" : pct(v);
}
function BasisNote({ t }) {
  const span = t.live?.span || 0;
  const minutes = span < 90 ? "1 分钟" : duration(span);
  switch (t.basis) {
    case "combined":
      return (
        <>
          用同一周期的实际额度变化校准近 {minutes}{" "}
          的本机用量。其他设备也可能消耗额度。
        </>
      );
    case "history":
      return <>按同一周期历次额度下降的间隔估算。读数取整会影响短时预测。</>;
    case "one":
      return <>只记录到一次下降，暂按整个观察时段的平均消耗粗估。</>;
    case "previous":
      return (
        <>
          按上周同一套餐、同一模型的折算比例，估算本周最近 {minutes} 的{" "}
          {t.live.count} 笔用量。采集到足够读数后改用本周比例。
        </>
      );
    case "calibrated":
      return (
        <>
          按本期多次余量下降校准近 {minutes} 的 {t.live.count}{" "}
          笔本机用量。近期读数仍在积累。
        </>
      );
    case "reference":
      return (
        <>
          近 {minutes} 记录了 {t.live.count}{" "}
          笔匹配用量。暂按套餐参考值粗估，取得更多实际读数后会自动校准。
        </>
      );
    default:
      return <>根据近期套餐余量变化估算。其他设备也可能消耗额度。</>;
  }
}
function Scenario({ left, rate, reset, floor, at, trend }) {
  const [multiple, choose] = useState(1);
  const instant = trend?.live?.instant;
  const one = multiple === "instant";
  const selected = multiple;
  const blank = one && !(instant > 0);
  const speed = one && !blank ? instant : one ? rate : rate * selected;
  const weak = (selected === 1 && !!trend.weak) || one;
  const seconds = (3600 * left) / speed;
  const floorSeconds = (3600 * (left - floor)) / speed;
  const remaining = Math.max(1, reset - at);
  const balance = left - (speed * remaining) / 3600;
  const reached = seconds < remaining;
  const share = Math.min(100, (100 * seconds) / remaining);
  const threshold =
    floor > 0 && floorSeconds > 0 && floorSeconds < remaining
      ? (floorSeconds / remaining) * 100
      : null;
  return (
    <div className="scenario">
      <div className="row spread wrap">
        <strong>按消耗速度试算</strong>
        <Tabs
          label="消耗速度倍数"
          list={[
            [0.5, "半速"],
            [1, "当前"],
            [2, "双倍"],
            ...(trend?.live || one ? [["instant", "近 1 分钟"]] : []),
          ]}
          value={selected}
          onChange={choose}
        />
      </div>
      {blank ? (
        <small className="minuteNote">
          近 60 秒没有可折算的本机用量。收到同一周期的记录后会更新。
        </small>
      ) : (
        <>
          <div className="row spread wrap">
            <span className="timeMath">
              {pct(left)} ÷ {speedText(speed)}/小时
            </span>
            <b>
              {at + seconds >= reset
                ? "可用到本期重置"
                : seconds < 60
                  ? "可用不足 1 分钟"
                  : "约可用 " + runtimeText(seconds, weak)}
            </b>
          </div>
          {one && (
            <small className="minuteNote">
              按近 60 秒的 {trend.live.minuteCount}{" "}
              笔用量单独试算，短时波动会放大。
              {trend.live.reference ? "采用套餐参考值。" : ""}
            </small>
          )}
          <div className={"futurePlan" + (reached ? " runsOut" : "")}>
            <div className="futureTrack">
              <i style={{ width: share + "%" }} />
              {threshold != null && (
                <b
                  data-help={"预计 " + date(at + floorSeconds) + " 到续跑门槛"}
                  style={{ left: threshold + "%" }}
                />
              )}
            </div>
            <div className="futureText">
              <small>本次读数</small>
              <small>
                {reached
                  ? "预计用完后等待 " + duration(remaining - seconds)
                  : "预计重置前剩余 " + pct(Math.max(0, balance))}
              </small>
              <small>下次重置</small>
            </div>
          </div>
          {floor > 0 && (
            <small>
              续跑门槛 {floor}% ·{" "}
              {left <= floor
                ? "已经触及"
                : at + floorSeconds >= reset
                  ? "预计本期内不会触及"
                  : floorSeconds < 60
                    ? "将在 1 分钟内触及"
                    : "约 " + runtimeText(floorSeconds, weak) + "后触及"}
            </small>
          )}
        </>
      )}
    </div>
  );
}
export function Detail({ k }) {
  const a = useApp(),
    live = a.live,
    at = useTick(1000);
  const {
    title,
    runtime,
    until,
    left,
    rate,
    reset,
    points,
    t: baseTrend,
  } = describe(a, k, at);
  const t = baseTrend && {
    ...baseTrend,
    live: lastMinute(baseTrend.live, Math.max(at, baseTrend.live?.end || 0)),
  };
  const floor = live.rules[k === "short" ? "minShort" : "minWeek"];

  return (
    <>
      <div className="row spread">
        <h2>{runtime || title}</h2>
        <b className="percent">{pct(left)}</b>
      </div>
      {reset && (
        <KV label="重置">
          {date(reset, true)} · {duration(reset - at)}后
        </KV>
      )}
      <WindowUsed kind={k} left={left} reset={reset} />
      <Spark points={points} interactive />
      {rate ? (
        <>
          {runtime && (
            <small>
              <b className="basisBadge">{basisName(t)}</b> <BasisNote t={t} />{" "}
              {t.limitedBy ? title + "。" : ""}
            </small>
          )}
          {runtime && until > at && (
            <Scenario
              left={left}
              rate={rate}
              trend={t}
              reset={reset}
              at={live.quota.at}
              floor={live.rules.enabled ? floor : 0}
            />
          )}
          <details className="projectionDetails">
            <summary>预测依据和波动范围</summary>
            <div className="stack tight">
              <KV label="预计消耗">{speedText(rate)}/小时</KV>
              {t.basis === "combined" && (
                <KV label="校准前的额度趋势">
                  {speedText(t.base)}/小时 · 近 {duration(t.fitSeconds)}
                </KV>
              )}
              {t.basis !== "combined" && (
                <KV label="观察时长">{duration(t.fitSeconds)}</KV>
              )}
              {(t.live?.anchored || t.live?.periodFit) && (
                <KV label={"近 " + duration(t.live.span) + "用量折算"}>
                  {speedText(t.live.rate)}/小时 · {t.live.count} 笔
                </KV>
              )}
              {t.live?.instant > 0 && (
                <KV label="近 60 秒用量折算">
                  {speedText(t.live.instant)}/小时 · {t.live.minuteCount} 笔
                </KV>
              )}
              {t.basis === "combined" && (
                <small>
                  近期读数决定主要趋势，近几分钟的负载最多占三分之一。输入、缓存读取与输出分别计权。
                </small>
              )}
              {t.basis === "reference" && (
                <small>
                  仅统计当前账号与周期内能核实的本机记录，按模型和缓存区分权重。套餐基准取自
                  「模型与渠道」中设置或导入的本机数据，实际额度以账号返回为准。
                </small>
              )}
              {t.eta > at && t.eta < reset && (
                <KV label="按当前速度">{date(t.eta)} 左右耗尽</KV>
              )}
              {t.waitAdjusted > at && (
                <KV label="含等待时间">约 {date(t.waitAdjusted)} 耗尽</KV>
              )}
              {t.early && t.late > at ? (
                <KV label="波动范围">
                  {t.early <= at ? "现在" : date(t.early)} 至 {date(t.late)}
                </KV>
              ) : t.early > at ? (
                <KV label="高消耗时">可能 {date(t.early)} 耗尽</KV>
              ) : null}
              {t.budget > 0 && (
                <KV label="撑到重置">平均每小时不超过 {pct(t.budget)}</KV>
              )}
              {Number.isFinite(t.error5) && (
                <small>
                  最近 {t.checks} 次对照，未来 5 分钟用量预测平均相差{" "}
                  {pct(t.error5)}。
                </small>
              )}
            </div>
          </details>
        </>
      ) : (
        <small>
          {live.quota.blocked || live.quota.allowed === false
            ? "使用受限时暂停时长预测。"
            : !reset
              ? title
              : left <= 0
                ? "本期额度已用完。"
                : t?.state === "idle" || t?.state === "flat"
                  ? "当前没有持续消耗。"
                  : "还没有足够的同周期记录可估算消耗速度。"}
          {left > 0 &&
            reset > at &&
            live.quota.allowed === true &&
            !live.quota.blocked &&
            " 若要用到重置，平均每小时最多消耗约 " +
              pct((left * 3600) / (reset - at)) +
              "。"}
        </small>
      )}
      <small>额度读数 {date(live.quota.at, true)} · 试算不会更改排班</small>
    </>
  );
}
export function Meters({ vertical = false }) {
  const a = useApp(),
    at = useTick(10000);
  return (
    <>
      <div className="quotaSummary row spread wrap">
        <QuotaState />
        {a.live.sampling?.last && (
          <small>{time(a.live.sampling.last, true)} 读取</small>
        )}
      </div>
      {a.live.quota.unavailable ? (
        a.live.quota.unavailable === "loading" && !a.stale ? (
          <div className="loadingTrack" />
        ) : (
          <small>
            {a.live.quotaError ||
              a.live.quota.reason ||
              (a.live.quota.unavailable === "api"
                ? "第三方线路按渠道规则核验。"
                : "暂时无法核对额度，稍后自动更新。")}
          </small>
        )
      ) : (
        <div
          className={
            "meters " +
            (vertical ? "vertical " : "") +
            (windows(a.live.quota).length === 1 ? "single" : "")
          }
        >
          {windows(a.live.quota).map((k) => {
            const d = describe(a, k, at);
            return (
              <button
                className={"meter " + k + (d.warn ? " caution" : "")}
                type="button"
                key={k}
                onClick={() =>
                  a.modal(names[k] + "额度明细", <Detail k={k} />, {
                    live: true,
                  })
                }
                data-help="查看剩余量变化、预计用完时间和估算依据"
              >
                <div className="row spread">
                  <strong>{names[k]}剩余</strong>
                  <ChevronRight />
                </div>
                <div className="row spread">
                  <b className="percent">{pct(d.left)}</b>
                  <small>
                    {d.rate
                      ? speedText(d.rate) + "/小时 · " + basisName(d.t)
                      : d.t?.count
                        ? d.t.count + " 个样本"
                        : ""}
                  </small>
                </div>
                <div className="track">
                  <i
                    style={{
                      width: Number.isFinite(d.left) ? d.left + "%" : "0",
                    }}
                  />
                </div>
                <div className="meterText">{d.runtime || d.title}</div>
                <small>
                  {d.reset
                    ? duration(d.reset - at) + "后重置 · " + date(d.reset)
                    : "重置时间待核对"}
                </small>
                {!vertical && <Spark points={d.points} />}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
export function MeterStrip() {
  const a = useApp(),
    at = useTick(15000);
  return (
    <div className="strip">
      {a.live.quota.unavailable ? (
        <QuotaState />
      ) : (
        windows(a.live.quota).map((k) => {
          const name = names[k];
          const d = describe(a, k, at);
          return (
            <button
              key={k}
              onClick={() =>
                a.modal(name + "额度明细", <Detail k={k} />, { live: true })
              }
            >
              <Clock3 />
              <span>
                {name}剩余 <b>{pct(d.left)}</b>
              </span>
            </button>
          );
        })
      )}
    </div>
  );
}
function TokenDetail({ t, radar }) {
  return (
    <>
      <strong>{t.name}</strong>
      <KV label="合计">{fmt(t.tokens)} tokens</KV>
      {t.pace && (
        <KV label={"近 " + t.pace.minutes + " 分钟"}>
          约 {fmt(t.pace.tokens)} tokens / 分钟
        </KV>
      )}
      {t.groups.map((g, i) => {
        const demo = radar?.items?.[g.model + ":" + g.effort];
        return (
          <div key={i} className="record">
            <strong>{model(g) || "未知模型"}</strong>
            <KV label="输入">
              {fmt(g.input)} · 含缓存{" "}
              {g.cacheKnown === false ? "未知" : fmt(g.cached)}
            </KV>
            <KV label="输出">
              {fmt(g.output)} · 含推理 {fmt(g.reasoning)}
            </KV>
            {demo && (
              <small>
                ModelDial 同配置测评：{fmt(demo.input + demo.output)}{" "}
                tokens，参考 {"$" + demo.usd}。不是此次任务的账单。
              </small>
            )}
          </div>
        );
      })}
      {t.partial && <small>记录不完整，实际数量可能更高。</small>}
    </>
  );
}
function Sampling() {
  const a = useApp(),
    s = a.live?.sampling;
  const [saving, setSaving] = useState(false);
  if (!s) return null;
  const inactive = !s.minutes || s.api;
  const message = s.api
    ? "API 模式 · 自动检测账号切换"
    : !s.minutes
      ? "仅在前台更新"
      : s.failures
        ? "下次重试 " + time(s.nextAt, true)
        : s.nextAt > Date.now() / 1000
          ? "若无新读数，" + time(s.nextAt, true) + " 自动更新"
          : "正在核对下一次采样时间";
  async function change(value) {
    setSaving(true);
    try {
      const sampling = await a.write(() =>
        a.plan("sampleInterval", { minutes: +value }),
      );
      a.patch({ sampling });
      a.toast(
        sampling.minutes
          ? "已保存后台采样间隔"
          : "已关闭后台采样，排班照常运行",
      );
    } catch (e) {
      a.alert(e.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="sampling row spread wrap">
      <div className="samplingInfo">
        <div className="row wrap">
          <b>后台采样</b>
          <Hint text="工作台在托盘或其他页面时也会记录额度。前台读数会顺延后台检查。此设置对本机当前 Bridge 配置生效，退出工作台后停止。只查询套餐用量，不发消息、不改变排班。" />
          <span
            className={"ink " + (s.error ? "amber" : inactive ? "" : "green")}
          >
            {message}
          </span>
        </div>
        <small>
          上次成功 {s.last ? date(s.last, true) : "暂无读数"}
          {s.background
            ? " · 上次后台采样 " + date(s.background, true)
            : !inactive
              ? " · 收进托盘后继续记录"
              : ""}
        </small>
        {s.error && (
          <small role="status" className="warnText">
            {s.error}
          </small>
        )}
        {!s.error && s.backgroundError && !inactive && (
          <small className="warnText">
            上次后台检查失败（{time(s.backgroundError.at, true)}） ·{" "}
            {s.backgroundError.reason} 前台读数已恢复。
          </small>
        )}
      </div>
      <div className="row">
        {saving && <LoaderCircle className="spin" aria-label="正在保存" />}
        <Select
          aria-label="后台采样间隔"
          disabled={saving || a.busy || a.lock}
          options={{
            0: "关闭",
            1: "每 1 分钟",
            2: "每 2 分钟",
            5: "每 5 分钟",
            10: "每 10 分钟",
          }}
          value={s.minutes}
          onChange={change}
        />
      </div>
    </div>
  );
}
export function Usage() {
  const a = useApp(),
    [span, set] = useState(900),
    [query, search] = useState("");
  const report = useLoad(
    () => a.plan("tokens", { span }),
    [span, a.live.scope],
    true,
  );
  useEffect(() => {
    if (a.hidden || a.lock || a.dialog || report.busy) return;
    const id = setTimeout(() => {
      if (!document.hidden) report.reload();
    }, 30000);
    return () => clearTimeout(id);
  }, [a.hidden, a.lock, !!a.dialog, report.busy, report.value, report.error]);
  const manual = useRef(a.refreshKey);
  useEffect(() => {
    if (manual.current !== a.refreshKey) {
      manual.current = a.refreshKey;
      report.reload();
    }
  }, [a.refreshKey]);
  const r = report.value,
    radar = r?.radar;
  const rows =
    r?.items.filter((t) =>
      [t.name, model(t)].join(" ").toLowerCase().includes(query.toLowerCase()),
    ) || [];
  const total = rows.reduce((n, t) => n + t.tokens, 0);
  return (
    <div className="scroll">
      <div className="settings stack wideSettings">
        <div className="row spread">
          <div className="row">
            <h2>套餐用量</h2>
            <Hint text="用量分析、排班动态、自动续跑和新建排班页可见时，以前台间隔更新。其他时候由后台采样补充读数。" />
          </div>
          <label className="row">
            <small>前台采样</small>
            <Select
              value={a.period}
              options={{ 10: "10 秒", 15: "15 秒", 30: "30 秒", 60: "1 分钟" }}
              onChange={(v) => a.setPeriod(+v)}
            />
          </label>
        </div>
        <Meters />
        <Sampling />
        <div className="paper stack">
          <div className="row spread wrap">
            <h2>会话用量</h2>
            <Tabs
              list={[
                [900, "15 分钟"],
                [3600, "1 小时"],
                [18000, "5 小时"],
              ]}
              label="用量周期"
              value={span}
              onChange={set}
            />
          </div>
          <ErrorBox message={report.error} retry={report.reload} />
          {report.busy && !r ? (
            <Load />
          ) : (
            r && (
              <>
                <div className="row spread wrap">
                  <b>{fmt(total)} tokens</b>
                  <small>
                    本机记录 · {time(r.at, true)} 更新 · 每 30 秒同步
                  </small>
                </div>
                <SearchBox
                  value={query}
                  onChange={search}
                  placeholder="按标题或模型筛选"
                />
                <div className="rows">
                  {rows.map((t) => (
                    <Entry
                      key={t.id}
                      icon={Activity}
                      title={t.name}
                      sub={[
                        model(t) || "模型未知",
                        t.partial
                          ? "部分记录"
                          : t.status === "live"
                            ? "近期活跃"
                            : "最近记录",
                        t.pace ? fmt(t.pace.tokens) + "/分" : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      tag={<b>{fmt(t.tokens)}</b>}
                      onClick={() =>
                        a.modal("用量明细", <TokenDetail t={t} radar={radar} />)
                      }
                    />
                  ))}
                  {!rows.length && <Empty>未找到对应时段的用量</Empty>}
                </div>
                <small>
                  {r.skipped || r.more
                    ? "有未读完的记录，当前不是完整总量。"
                    : ""}
                  按输入与输出求和，缓存和推理不重复计入。套餐余量不能直接换算为
                  tokens。
                </small>
              </>
            )
          )}
        </div>
        {r && (
          <div className="paper stack">
            <RadarPanel
              radar={radar}
              onUpdate={(value) =>
                report.set((current) => ({ ...current, radar: value }))
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
