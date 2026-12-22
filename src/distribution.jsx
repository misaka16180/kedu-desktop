import { ShareInline } from "./portion";
import { rollup } from "./shares";
import { useState, useMemo, useRef, useEffect } from "react";
import { ArrowRight, X } from "lucide-react";
import { useApp, time } from "./core";

import {
  defaults,
  stepName,
  steps,
  timeline,
  measured,
  idOf,
} from "./telemetry";
import { metricLabel, metricText } from "./pulse";

const day = (t) => {
  const d = new Date(t * 1000);
  return d.getMonth() + 1 + "/" + d.getDate();
};
const rangeText = (b, step, span) => {
  if (!b) return "";
  if (step === 86400 && !b.partial) return day(b.t);
  const end = b.to % 60 === 0 ? time(b.to) : time(b.to - 1, true);
  return (
    (span === "week" || span === "month" || span === "day"
      ? day(b.from) + " "
      : "") +
    time(b.from, b.from % 60 > 0) +
    " – " +
    (end === "00:00" ? "24:00" : end)
  );
};
function axisLabel(b, step, span) {
  if (span === "week" || span === "month") return day(b.t);
  return time(b.t);
}
function axisIndexes(bins, step, span, slots) {
  const multi = span === "week" || span === "month";
  const indices = [];
  let previous;
  for (let j = 0; j < bins.length; j++) {
    const label = axisLabel(bins[j], step, span);
    if (!multi || !j || previous !== label) indices.push(j);
    previous = label;
  }
  const scale = Math.max(1, Math.ceil(indices.length / slots));
  return indices.filter(
    (index, k) => k % scale === 0 && (k === 0 || index / bins.length < 0.94),
  );
}
function barTip(b, metric, fx, span, step, cc) {
  const head = rangeText(b, step, span);
  const reason =
    metric === "member"
      ? "未能分摊"
      : metric === "cache"
        ? "输入数据不足"
        : "缺少计价依据";
  return (
    head +
    "　" +
    (!b.rows
      ? "没有记录"
      : b.v == null
        ? reason
        : metricLabel(metric, cc) + " " + metricText(b.v, metric, fx))
  );
}
function ChartKey({ metric, summary, cc }) {
  const x = summary;
  const total = metric === "total",
    net = metric === "net";
  if (total || net)
    return (
      <div className="barKey">
        <span>
          <i />
          {total ? "缓存读取" : "输出"}
        </span>
        <span>
          <i />
          {total ? (x?.unknown ? "其余用量" : "未缓存用量") : "非缓存输入"}
        </span>
      </div>
    );
  if (metric === "hits" || (metric === "count" && cc))
    return (
      <div className="barKey errorsKey">
        <span>
          <i />
          错误响应
        </span>
        <span>
          <i />
          其他响应
        </span>
      </div>
    );
  if (metric === "member")
    return (
      <span className="barFootnote">
        {x.officialCount
          ? x.matched + " / " + x.officialCount + " 笔官方用量参与估算"
          : "本时段没有已识别的官方用量"}
      </span>
    );
  if (metric === "cache")
    return <span className="barFootnote">缓存读取量 ÷ 输入总量</span>;
  if (metric === "cost")
    return (
      <span className="barFootnote">
        {cc ? "按代理记录估算" : "按 API 标准价估算"}
        {x.missing ? " · " + x.missing + " 笔缺少价格" : ""}
      </span>
    );
  return null;
}
function Leading({ bin, metric }) {
  const { ledger: l } = useApp();
  const info = useMemo(() => {
    const groups = new Map();
    for (const r of bin.records) {
      const id = idOf(r);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(r);
    }
    const ranked = [];
    for (const [id, list] of groups) {
      const k = metric === "cache" ? "total" : metric;
      const v =
        metric === "cache"
          ? list.reduce((n, r) => n + (r[4] || 0), 0)
          : measured(list, k).v;
      if (v != null && v > 0) ranked.push({ id, v, k });
    }
    return ranked.sort((a, b) => b.v - a.v)[0];
  }, [bin, metric]);
  if (!info)
    return (
      <small>{bin.rows ? "本时段暂无可比较的用量" : "这个时段没有记录"}</small>
    );
  const name = l.meta[info.id]?.[0] || "未命名会话";
  return (
    <div className="leading">
      <span>
        {metric === "cache"
          ? "缓存读取最多"
          : metric === "hits"
            ? "响应最多"
            : "用量最高"}
      </span>
      <b data-clipped={name}>{name}</b>
      <strong>{metricText(info.v, info.k, l.fx)}</strong>
    </div>
  );
}

export function Distribution({
  records,
  metric,
  span,
  at,
  from,
  summary,
  compact = false,
  cc = false,
  selection,
  onSelect,
  onOpen,
  toggleTokens,
  rememberStep,
  initialStep,
}) {
  const a = useApp(),
    l = a.ledger;
  const [custom, setStep] = useState(initialStep || 0),
    [full, setFull] = useState(false),
    [hover, pick] = useState(null),
    [keyboard, setKey] = useState(false);
  const box = useRef(null);
  const step = steps[span]?.includes(custom) ? custom : defaults[span];
  const layout = useMemo(
    () => timeline(records, metric, span, from, at, step, full),
    [records, metric, span, from, at, step, full],
  );
  const { bins, top, scale, trim } = layout;
  const quotas = useMemo(
    () => (metric === "hits" ? [] : bins.map((bin) => rollup(bin.records))),
    [bins, metric],
  );
  const [size, width] = useState(590);
  useEffect(() => {
    if (!box.current) return;
    const r = new ResizeObserver((entries) =>
      width(Math.max(80, Math.floor(entries[0].contentRect.width))),
    );
    r.observe(box.current);
    return () => r.disconnect();
  }, [!!bins.length]);
  useEffect(() => {
    pick(null);
    setFull(false);
    setKey(false);
  }, [metric, span]);
  const indexFor = (t) =>
    t == null ? -1 : bins.findIndex((b) => t >= b.t && t < b.end);
  const pinned = indexFor(selection?.[0]);
  const preview = indexFor(hover);
  const index =
    preview >= 0
      ? preview
      : pinned >= 0
        ? pinned
        : top
          ? bins.indexOf(top)
          : Math.max(0, bins.length - 1);
  const b = bins[index];
  const state =
    pinned === index ? "已选" : preview >= 0 ? "时段" : top ? "峰值" : "时段";
  const inspect = (bin) => [bin.from, bin.to];
  function pin(bin) {
    if (!bin) return;
    onSelect(bin === bins[pinned] ? null : inspect(bin));
    pick(null);
  }
  function get(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return bins[
      Math.min(
        bins.length - 1,
        Math.max(0, Math.floor(((e.clientX - r.x) / r.width) * bins.length)),
      )
    ];
  }
  function key(e) {
    if (
      ![
        "Home",
        "End",
        "ArrowLeft",
        "ArrowRight",
        " ",
        "Enter",
        "Escape",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    setKey(true);
    if (e.key === "Escape") {
      pick(null);
      onSelect(null);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      pin(b);
      return;
    }
    const i =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? bins.length - 1
          : Math.min(
              bins.length - 1,
              Math.max(0, index + (e.key === "ArrowLeft" ? -1 : 1)),
            );
    pick(bins[i].t);
  }

  const ticks = axisIndexes(
    bins,
    step,
    span,
    Math.max(2, Math.floor(size / 74)),
  );
  const tokens = metric === "total" || metric === "net";
  const pct = metric === "cache";
  const status = metric === "hits" || (metric === "count" && cc);
  const quantity = (n) => metricText(n, metric, l.fx);
  const invalid =
    metric === "member"
      ? "无可分摊记录"
      : pct || metric === "net"
        ? "输入数据不足"
        : "未计价";
  const gaps = metric === "member" || metric === "cost" || metric === "net";
  const title =
    metric === "out"
      ? "输出 Tokens"
      : metric === "hits"
        ? "HTTP 响应分布"
        : metric === "member"
          ? "订阅成本分布"
          : metric === "cost"
            ? cc
              ? "渠道费用分布"
              : "API 估值分布"
            : pct
              ? "缓存命中率"
              : metric === "count"
                ? "记录分布"
                : "分时用量";
  function handleStep(v) {
    setStep(v);
    rememberStep?.(v);
    pick(null);
    onSelect(null);
  }
  const hasValue = !!top;
  const active = b && b.v != null;
  return (
    <div
      className={"distribution " + (compact ? "compactBars" : "fullBars")}
      data-kind={metric}
    >
      <div className="barControls">
        <h3>{title}</h3>
        {toggleTokens && tokens && (
          <button
            className="excludeCache"
            aria-label="分时统计排除缓存"
            aria-pressed={metric === "net"}
            onClick={toggleTokens}
            data-help="只看没有命中缓存的输入和输出，保留原始用量记录"
          >
            排除缓存
          </button>
        )}
        <span className="fill" />
        {trim > 0 && (
          <button
            className="trimRange"
            onClick={() => {
              setFull(!full);
              pick(null);
            }}
            data-help={
              full ? "从第一笔所在时段开始显示" : "从今天零点显示到本次更新"
            }
          >
            {full ? "从首笔看" : "从零点看"}
          </button>
        )}
        <select
          aria-label="分时统计粒度"
          value={step}
          onChange={(e) => handleStep(+e.target.value)}
        >
          {steps[span].map((v) => (
            <option key={v} value={v}>
              {stepName(v)}
            </option>
          ))}
        </select>
      </div>
      {b && (
        <div className="barsReadout">
          <span className={"periodTag " + (pinned === index ? "selected" : "")}>
            {state}
          </span>
          <span>{rangeText(b, step, span)}</span>
          <b>
            {active
              ? quantity(b.v) + (tokens ? " Tokens" : "")
              : b.rows
                ? invalid
                : "无记录"}
          </b>
          <ShareInline stats={quotas[index]} />
          {gaps && b.missing > 0 && active && (
            <span
              className="barCoverage"
              data-help={b.missing + " 条记录缺少计价或用量依据"}
            >
              已计 {b.rows - b.missing}/{b.rows} 条
            </span>
          )}
          {b.partial && (
            <span className="partialMark">
              {b.to === at + 1 ? "进行中" : "部分时段"}
            </span>
          )}
          <span className="fill" />
          {pinned >= 0 ? (
            <button
              className="unpin"
              onClick={() => {
                onSelect(null);
                pick(null);
              }}
            >
              取消选择 <X />
            </button>
          ) : (
            !compact &&
            !(gaps && b.missing > 0) && <small>点击柱子锁定时段</small>
          )}
        </div>
      )}
      <div className="barStage">
        <div className="barScale">
          {[1, 0.5, 0].map((x) => (
            <span key={x}>{x ? quantity(x * scale) : "0"}</span>
          ))}
        </div>
        <div ref={box} className="barSurface">
          <div className="barGrid" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <i key={i} />
            ))}
          </div>
          {b && (
            <div
              className="periodBars"
              data-step={step}
              tabIndex={0}
              role="slider"
              aria-label="分时图，方向键浏览，回车选择时段，Esc 取消"
              aria-valuemin={1}
              aria-valuemax={bins.length}
              aria-valuenow={index + 1}
              aria-valuetext={barTip(b, metric, l.fx, span, step, cc)}
              onPointerMove={(e) => {
                setKey(false);
                pick(get(e).t);
              }}
              onPointerLeave={() => {
                if (!keyboard) pick(null);
              }}
              onKeyDown={key}
              onBlur={() => {
                pick(null);
                setKey(false);
              }}
              onClick={(e) => pin(get(e))}
            >
              {bins.map((x, i) => {
                const high = x.v != null && x.v > 0;
                const second =
                  tokens || status
                    ? Math.max(0, Math.min(100, (100 * x.second) / (x.v || 1)))
                    : 0;
                return (
                  <div
                    key={x.t}
                    data-from={x.from}
                    data-to={x.to}
                    data-value={x.v ?? ""}
                    className={
                      "barSlot" +
                      (index === i ? " focused" : "") +
                      (i === pinned ? " pinned" : "") +
                      (x.partial ? " partial" : "") +
                      (!x.rows ? " idle" : "")
                    }
                  >
                    {high ? (
                      <div
                        className="barMark"
                        style={{ height: (100 * x.v) / scale + "%" }}
                      >
                        {second > 0 && <i style={{ height: second + "%" }} />}
                      </div>
                    ) : x.rows ? (
                      <i className={x.v == null ? "missingBar" : "zeroBar"} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
          <div className="barTimes" aria-hidden="true">
            {ticks.map((i) => (
              <span key={i} style={{ left: (100 * i) / bins.length + "%" }}>
                {axisLabel(bins[i], step, span)}
              </span>
            ))}
          </div>
          {!hasValue && (
            <div className="noBars">
              {records.length ? invalid : "此时段没有记录"}
            </div>
          )}
        </div>
      </div>
      <div className="barLegend">
        <ChartKey metric={metric} summary={summary} cc={cc} />
        {bins.some((x) => x.partial) && (
          <span>
            <i className="partialSwatch" />
            未满时段
          </span>
        )}
        {bins.some((x) => x.rows && x.v == null) && (
          <span>
            <i className="missingSwatch" />
            缺少读数
          </span>
        )}
      </div>
      {!compact && b && (
        <div className="barExtra">
          <Leading bin={b} metric={metric} />
          {b.rows > 0 && (
            <button className="goLog" onClick={() => onOpen(b, step)}>
              {pinned >= 0 ? "查看该时段" : "查看明细"}
              <ArrowRight />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
