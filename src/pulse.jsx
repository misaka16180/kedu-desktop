import { rollup, shareLine } from "./shares";
import { useLayoutEffect, useMemo, useRef, useState, useId } from "react";
import { ArrowUpRight } from "lucide-react";
import { useApp, useTick, time, date, Tabs, Hint } from "./core";
import { short, amount, fmt } from "./ledger";
import { cachePercent } from "./membership";
import {
  trace,
  sample,
  signal,
  metrics,
  stamp,
  idOf,
  measured,
} from "./telemetry";

export const isMoney = (k) => k === "cost" || k === "member";
export function metricText(v, k, fx) {
  if (!Number.isFinite(v)) return "—";
  return isMoney(k)
    ? amount(v, fx)
    : k === "cache"
      ? cachePercent(v)
      : k === "count" || k === "hits"
        ? fmt(v)
        : short(v);
}
export function metricLabel(k, cc = false) {
  return k === "cost" && cc
    ? "渠道估值"
    : k === "count" && cc
      ? "请求数"
      : metrics[k];
}
export function perMinute(k) {
  return k === "cache"
    ? ""
    : isMoney(k)
      ? "/ 分钟"
      : k === "count" || k === "hits"
        ? "次 / 分钟"
        : "Tokens / 分钟";
}
const ageText = (age) =>
  age < 1
    ? "刚刚"
    : age < 60
      ? age + " 秒前"
      : age < 3600
        ? Math.floor(age / 60) + " 分钟前"
        : age < 86400
          ? Math.floor(age / 3600) + " 小时前"
          : Math.floor(age / 86400) + " 天前";
const rates = [
  ["total", "含缓存"],
  ["net", "排除缓存"],
  ["out", "仅输出"],
];
const intervals = [
  [300, "5 分钟"],
  [900, "15 分钟"],
  [3600, "1 小时"],
];
function waveform(data, kind, width, height) {
  const { frames, start, end, scale } = data;
  const x = (t) =>
    Math.round(((t - start) / (end - start)) * width * 100) / 100;
  const y = (v) => Math.round((height - 4) * (1 - v / scale) * 100) / 100 + 2;
  // A gap in a ratio or in pricing is a break in the line, never a fake zero.
  const canZero = kind !== "cache";
  let line = "",
    area = "",
    path = "",
    begin,
    tail;
  const finish = () => {
    if (!path) return;
    line += path;
    area += path + "V" + (height - 2) + "H" + begin + "Z";
    path = "";
  };
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i],
      nx = x(frames[i + 1]?.t ?? end);
    const v = f.v ?? (!f.count && canZero ? 0 : null);
    if (v == null) {
      finish();
      tail = null;
      continue;
    }
    tail = y(v);
    if (!path) {
      begin = x(f.t);
      path = "M" + begin + "," + tail;
    } else path += "V" + tail;
    path += "H" + nx;
  }
  finish();
  return { line, area, x, y, tail };
}
function MinuteTip({ rows, t, kind, side, locked }) {
  const { ledger: l } = useApp();
  const minute = useMemo(() => {
    let start = 0,
      end = rows.length;
    while (start < end) {
      const mid = (start + end) >>> 1;
      if (stamp(rows[mid]) < t - 59) start = mid + 1;
      else end = mid;
    }
    const result = [];
    for (let i = start; i < rows.length && stamp(rows[i]) <= t; i++)
      result.push(rows[i]);
    const bySession = new Map();
    for (const row of result) {
      const id = idOf(row);
      if (!bySession.has(id)) bySession.set(id, []);
      bySession.get(id).push(row);
    }
    let n = null,
      best;
    for (const [id, items] of bySession) {
      const amount =
        kind === "cache"
          ? items.reduce(
              (x, e) => x + ((Array.isArray(e) ? e[4] : e.c) ?? 0),
              0,
            )
          : measured(items, kind).v;
      if (amount != null && (n == null || amount > n)) {
        n = amount;
        best = id;
      }
    }
    return {
      best,
      n,
      count: result.length,
      portion: shareLine(rollup(result)),
    };
  }, [rows, t, kind]);
  return (
    <div className={"minuteTip " + side} aria-hidden="true">
      {minute.best && (
        <>
          <small>
            {kind === "cache" ? "缓存读取最多" : "占比最高"} ·{" "}
            {metricText(minute.n, kind === "cache" ? "total" : kind, l.fx)}
          </small>
          <b>{l.meta[minute.best]?.[0] || "未命名会话"}</b>
        </>
      )}
      <small>
        {minute.portion && (
          <span className="minutePortion">本分钟 · {minute.portion}</span>
        )}
        {minute.count
          ? (locked ? "已选 " : "点击查看 ") + minute.count + " 条记录"
          : "该分钟无记录"}
      </small>
    </div>
  );
}
function RateTrace({
  derived,
  kind,
  horizon,
  end,
  compact,
  hover,
  onHover,
  onSelect,
  disabled,
  paused,
  rows,
  selection,
  onClear,
}) {
  const id = useId().replaceAll(":", "");
  const pathGroup = useRef(null),
    last = useRef(null);
  const a = useApp(),
    fx = a.ledger.fx;
  const W = 800,
    H = 108;
  const { line, area, x, y, tail } = useMemo(
    () => waveform(derived, kind, W, H),
    [derived, kind],
  );
  const start = end - horizon,
    over = hover != null && hover >= start && hover <= end;
  const target = over ? hover : end;
  // Slide the historical geometry by exactly one second. The marker and
  // tooltip use the sampled data immediately. No synthetic token events.
  useLayoutEffect(() => {
    const g = pathGroup.current,
      prev = last.current;
    last.current = { end, horizon, kind };
    if (
      !g?.animate ||
      !prev ||
      disabled ||
      paused ||
      over ||
      prev.kind !== kind ||
      prev.horizon !== horizon ||
      end - prev.end !== 1 ||
      document.hidden ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const distance = g.ownerSVGElement.clientWidth / horizon;
    if (distance < 0.14) return;
    const run = g.animate(
      [
        { transform: "translateX(" + distance + "px)" },
        { transform: "translateX(0px)" },
      ],
      { duration: 970, easing: "linear" },
    );
    return () => run.cancel();
  }, [end, horizon, kind, over, paused, disabled]);
  const value = sample(derived.points, target);
  const label = metricText(value.v, kind, fx);
  function at(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.min(
      end,
      Math.max(
        start,
        Math.round(start + (horizon * (e.clientX - r.left)) / r.width),
      ),
    );
  }
  function key(e) {
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "Enter",
        " ",
        "Home",
        "End",
        "Escape",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    if (e.key === "Escape") {
      onHover(null);
      if (selection) onClear?.(null);
    } else if (e.key === "Enter" || e.key === " ") {
      if (!disabled) onSelect(target);
    } else
      onHover(
        e.key === "Home"
          ? start
          : e.key === "End"
            ? end
            : Math.max(
                start,
                Math.min(
                  end,
                  target +
                    (e.key === "ArrowLeft" ? -1 : 1) *
                      (e.shiftKey ? 60 : Math.max(1, horizon / 300)),
                ),
              ),
      );
  }
  const tickCount =
    horizon === 900 ? 3 : horizon === 300 ? (compact ? 1 : 5) : 4;
  return (
    <div className={"rateTrace" + (compact ? " compactTrace" : "")}>
      {!compact && (
        <div className="pulseScale" aria-hidden="true">
          <span>{metricText(derived.scale, kind, fx)}</span>
          <span>{metricText(derived.scale / 2, kind, fx)}</span>
          <span>{kind === "cache" ? "0%" : "0"}</span>
        </div>
      )}
      <div
        className="pulseField"
        role="slider"
        tabIndex={0}
        aria-valuemin={start}
        aria-valuemax={end}
        aria-valuenow={target}
        aria-label="实时速率波形，方向键移动，回车查看这一分钟的记录"
        aria-valuetext={
          time(target, true) +
          " " +
          (value.count ? label + " " + perMinute(kind) : "无记录")
        }
        onPointerMove={(e) => onHover(at(e))}
        onPointerLeave={() => onHover(null)}
        onBlur={() => onHover(null)}
        onKeyDown={key}
        onClick={(e) => {
          if (!disabled) onSelect(at(e));
        }}
      >
        <svg
          viewBox={"0 0 " + W + " " + H}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={"wave" + id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".29" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {[2, H / 2, H - 2].map((v) => (
            <path className="guideGrid" key={v} d={"M0 " + v + "H" + W} />
          ))}
          <g ref={pathGroup}>
            {area && <path d={area} fill={"url(#wave" + id + ")"} />}
            {line && <path className="traceLine" d={line} />}
          </g>
          {over && (
            <path d={"M" + x(target) + " 0V" + H} className="traceCross" />
          )}
        </svg>
        {tail != null && (
          <i className="traceEnd" style={{ top: (100 * tail) / H + "%" }} />
        )}
        {over && value.v != null && (
          <i
            className="tracePick"
            style={{
              top: (100 * y(value.v)) / H + "%",
              left: (100 * x(target)) / W + "%",
            }}
          />
        )}
        {!derived.frames.some((row) => row.v != null) && !over && (
          <small className="traceEmpty">
            {derived.missing
              ? "暂无可计算的读数"
              : kind === "cache"
                ? "暂无有效输入"
                : "此时段未记录到用量"}
          </small>
        )}
        {over && !compact && !disabled && (
          <MinuteTip
            rows={rows}
            t={target}
            kind={kind}
            side={target > start + horizon / 2 ? "tipLeft" : "tipRight"}
            locked={selection?.[1] === target + 1}
          />
        )}
        <div className="pulseTimes" aria-hidden="true">
          {Array.from({ length: tickCount + 1 }, (_, j) => {
            const sec = (horizon * (tickCount - j)) / tickCount;
            const text =
              disabled || paused
                ? time(end - sec, !compact && horizon <= 900)
                : sec
                  ? sec === 3600
                    ? "1 小时前"
                    : sec / 60 + " 分钟前"
                  : "现在";
            return (
              <span key={j} style={{ left: (100 * j) / tickCount + "%" }}>
                {text}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Pulse({
  rows,
  metric = "total",
  onMetric,
  compact = false,
  paused = null,
  unavailable = false,
  loading = false,
  onRange,
  cc = false,
  partial = false,
  initialWindow,
  onWindow,
  selection,
}) {
  const a = useApp(),
    l = a.ledger,
    tick = useTick(1000);
  const [own, change] = useState("total"),
    [seconds, setSeconds] = useState(initialWindow || 900),
    [cursor, focus] = useState(null);
  const kind = onMetric ? metric : own;
  const label = metricLabel(kind, cc);
  const showTokens = ["total", "net", "out"].includes(kind);
  const setKind = onMetric || change;
  const failedAt = useRef(0);
  if (unavailable && !failedAt.current) failedAt.current = tick;
  else if (!unavailable) failedAt.current = 0;
  const end = paused ?? (unavailable ? failedAt.current : tick);
  const horizon = seconds;
  // Prepare event edges once per source change, not once per animation frame.
  const base = Math.floor(end / 60) * 60;
  const ceiling = paused ?? (unavailable ? end : base + 59);
  const data = useMemo(
    () => signal(rows || [], kind, base - horizon - 60, ceiling),
    [rows, kind, base, horizon, ceiling],
  );
  const graph = useMemo(
    () => ({ ...trace(data, end, horizon), points: data.points }),
    [data, end, horizon],
  );
  const position = cursor ?? (selection ? selection[1] - 1 : null);
  const hover = position != null && position >= graph.start && position <= end;
  const minuteRows = useMemo(
    () =>
      rows
        ?.filter((r) => stamp(r) >= base - horizon - 60)
        .sort((a, b) => stamp(a) - stamp(b)) || [],
    [rows, base, horizon],
  );
  const point = hover ? sample(data.points, position) : graph.last;
  const recent = data.latest && data.latest <= end ? data.latest : 0;
  const empty = point.count === 0;
  const shown =
    empty && kind !== "cache" && !unavailable && !loading ? 0 : point.v;

  const note = hover
    ? compact
      ? time(position, true) + " · " + point.count + " 条"
      : "截至 " + time(position, true) + " 的 60 秒"
    : loading
      ? "正在读取本机记录"
      : unavailable
        ? "保留上次读数"
        : paused
          ? "停在 " + time(end, true)
          : recent
            ? "最近一笔 " + ageText(end - recent)
            : "暂未收到记录";
  const help =
    "每秒向前移动，按本机记录的时间统计截至该秒的 60 秒用量。生成记录可能成批写入。没有新记录时速率下降，不能据此判断会话已停止。" +
    (partial ? "部分记录缺失，实际用量可能更高。" : "");
  function open(t) {
    if (loading || unavailable) return;
    const bounds = [t - 59, t + 1];
    if (onRange) {
      onRange(bounds);
      focus(null);
    } else
      a.go("realtime", {
        source: "codex",
        span: "hour",
        metric: kind,
        bounds,
        horizon,
        at: end,
        view: "wave",
        origin: a.page,
      });
  }
  return (
    <section
      className={
        "signalPanel " +
        (compact ? "smallSignal" : "wideSignal") +
        (unavailable || paused || loading ? " quietSignal" : "")
      }
    >
      <div className="signalHead">
        {compact ? (
          <button
            className="signalTitle"
            data-help="打开实时用量"
            onClick={() =>
              a.go("realtime", {
                source: "codex",
                metric: kind,
                view: "wave",
                horizon,
              })
            }
          >
            <span className="signalDot" />
            实时速率 <ArrowUpRight />
          </button>
        ) : (
          <span className="signalTitle">
            <span className="signalDot" />
            {showTokens ? "实时速率" : label + "趋势"}
          </span>
        )}
        <Hint text={help} />
        {!compact && <small className="minuteWindow">滚动 60 秒</small>}
        {compact ? (
          <select
            value={seconds}
            data-help="选择要回看的波形长度，每个位置仍统计此前 60 秒"
            aria-label="波形时长"
            onChange={(e) => {
              focus(null);
              setSeconds(+e.target.value);
            }}
          >
            {intervals.map(([k, t]) => (
              <option key={k} value={k}>
                近 {t}
              </option>
            ))}
          </select>
        ) : (
          <>
            {showTokens && (
              <Tabs
                label="波形用量构成"
                list={rates}
                value={kind}
                onChange={(k) => {
                  focus(null);
                  setKind(k);
                }}
              />
            )}
            <span className="fill" />
            <Tabs
              label="波形时长"
              list={intervals}
              value={seconds}
              onChange={(s) => {
                focus(null);
                setSeconds(s);
                onWindow?.(s);
              }}
            />
          </>
        )}
      </div>
      <div className="signalBody">
        <div className="rateHeadline">
          <div
            className="rateValue"
            data-help={
              point.v == null
                ? note
                : (!isMoney(kind) && kind !== "cache"
                    ? fmt(point.v)
                    : metricText(point.v, kind, l.fx)) +
                  " " +
                  perMinute(kind)
            }
          >
            <b>{loading ? "—" : metricText(shown, kind, l.fx)}</b>
            <span>{perMinute(kind) || "命中"}</span>
          </div>
          <small
            className="rateWhen"
            data-help={recent ? date(recent, true) : note}
          >
            {note}
          </small>
          {!compact && (
            <small className="ratePeak">
              {hover
                ? point.count + " 条记录"
                : graph.frames.some((f) => f.v != null)
                  ? "峰值 " + metricText(graph.peak, kind, l.fx)
                  : "暂无峰值"}
              {point.missing > 0 ? " · 样本不全" : ""}
            </small>
          )}
        </div>
        <RateTrace
          derived={graph}
          kind={kind}
          end={end}
          horizon={seconds}
          compact={compact}
          hover={position}
          rows={minuteRows}
          selection={selection}
          onClear={onRange}
          onHover={focus}
          onSelect={open}
          disabled={loading || unavailable}
          paused={!!paused}
        />
      </div>
      {compact && (
        <Tabs
          label="波形用量构成"
          list={rates}
          value={kind}
          onChange={(k) => {
            focus(null);
            change(k);
          }}
        />
      )}
    </section>
  );
}
