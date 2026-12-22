import { ShareCell, ShareDetail, ShareInline, ShareTrigger } from "./portion";
import {
  windows,
  portionText,
  shareLine,
  shareNotes,
  rollup,
  scopedValue,
  scopeLabel,
} from "./shares";
import { useTimeCursor } from "./inspection";
import { Allowance } from "./allowance";
import { Pulse, metricText, metricLabel } from "./pulse";
import { Distribution } from "./distribution";
import { calendar } from "./telemetry";
import { RadarDialog } from "./radar";
import { PlanPanel, Hits, cachePercent, MembershipDetail } from "./membership";
import { rateFor, longThreshold } from "./valuation";
import { useState, useMemo, useRef, useEffect } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  ArrowRight,
  CalendarPlus,
  ShieldCheck,
  SquareArrowOutUpRight,
  Info,
  Activity,
  Rows3,
} from "lucide-react";
import {
  useApp,
  useTick,
  Button,
  Badge,
  Hint,
  Tabs,
  SearchBox,
  Select,
  Empty,
  Load,
  KV,
  ErrorBox,
  date,
  time,
  pending,
  actionNeeded,
} from "./core";

import { Control } from "./board";
import {
  group,
  sum,
  short,
  fmt,
  percent,
  rates,
  spans,
  routes,
  compactModel,
  since,
} from "./ledger";
const days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const pad = (n) => String(n).padStart(2, "0");
function Range({ full = false }) {
  const { ledger: l, page } = useApp();
  return (
    <div className="range">
      <Tabs
        label="统计时段"
        value={l.span}
        list={Object.entries(spans).filter(
          ([k]) =>
            full ||
            !(page === "mini" ? ["day", "month"] : ["day"]).includes(k) ||
            l.span === k,
        )}
        onChange={l.range}
      />
    </div>
  );
}
function Source() {
  const a = useApp(),
    l = a.ledger,
    d = l.data;
  return (
    <button
      className="sourceInfo"
      onClick={() => a.modal("本机数据范围", <Evidence />, { live: true })}
    >
      <Info />
      {l.error
        ? "读取失败"
        : d?.backfill
          ? "正在补齐历史"
          : !d
            ? "正在读取本机记录"
            : d.skipped || d.more || d.forks || d.httpNote
              ? "部分记录 · 查看范围"
              : "本机记录"}
      {d ? " · " + time(d.at, true) : ""}
    </button>
  );
}
function Evidence() {
  const { ledger: l } = useApp(),
    d = l.data;
  return (
    <div className="stack evidence">
      <h3>当前账号 · 近 30 天内的未归档会话</h3>
      <KV label="已核对会话">{Object.keys(l.meta).length}</KV>
      <KV label="可见 HTTP 响应">{fmt(d?.http.length)} 条</KV>
      <KV label="Token 用量增量">{fmt(d?.events.length)} 条</KV>
      {d?.historyPending > 0 && (
        <KV label="正在分段补读">{d.historyPending} 个会话</KV>
      )}
      <KV label="可读取用量文件">{d?.readable ?? "—"} 个会话</KV>
      <KV label="其中计数不连续或有截断">
        {(d?.skipped || 0) - (d?.unavailable || 0)} 个会话
      </KV>
      <KV label="本机文件缺失或无法核对">{d?.unavailable || 0} 个会话</KV>
      <KV label="排除继承历史的分支">{d?.forks || 0} 个</KV>
      <small>
        会话索引和实际存在的用量文件可能不同。请求日志取自 Codex
        本机诊断库，只统计能核对会话的 /responses HTTP
        响应。诊断库可能轮转，WebSocket
        请求、未留下响应的失败及部分重试可能缺失。
      </small>
      <small>
        用量按会话的累计计数差值计算。缓存属于输入，推理属于输出。没有共同请求编号时，两种记录分开展示。最多读取
        480 个会话、6,000 条 HTTP 响应和 32,000
        条用量记录。大文件先显示最近记录，再分段补齐，每份最多回溯末尾 2 GiB。
      </small>
      {d?.httpNote && <small>{d.httpNote}</small>}
      <small>
        API
        估值按本地参考单价计算，无法确认单价或缓存的记录不计入。订阅成本估算按本机识别的套餐和参考基准计算，支持手填月费。渠道加价以账单为准。
      </small>
    </div>
  );
}
function Watch() {
  const a = useApp(),
    jobs = a.live.jobs,
    r = a.live.rules,
    q = a.overview?.queue,
    t = useTick(15000);
  const wait = jobs.filter(pending).sort((x, y) => x.due - y.due),
    review = jobs.filter(actionNeeded),
    target = wait[0] || review[0],
    running = r.enabled && q?.worker && !q?.held;
  return (
    <section className="tile watchTile">
      <div className="cap">
        <h3>自动续跑</h3>
        <span className={"lamp " + (running ? "on" : "")}>
          {r.held
            ? "已暂停"
            : running
              ? "监听中"
              : r.enabled
                ? "待核实"
                : "关闭"}
        </span>
        <button className="jump" onClick={() => a.go("auto")}>
          规则 <ArrowUpRight />
        </button>
      </div>
      <button
        className="nextRow"
        onClick={() => a.go("jobs", target ? { job: target.key } : {})}
      >
        <span>
          <b>{target ? target.target.name : "暂无等待任务"}</b>
          <small>
            {wait.length
              ? "下次核验 " + date(target.due, true)
              : target
                ? "待核对 · " + (target.note || "查看详情")
                : running
                  ? "中断后按会话规则处理"
                  : "查看排班与投递记录"}
          </small>
        </span>
        <ChevronRight />
      </button>
      <div className="queueNums">
        {[
          [wait.length, "待执行"],
          [review.length, "需核对"],
          [jobs.filter((j) => j.activityAt > t - 86400).length, "24h 有进展"],
        ].map(([n, title]) => (
          <button
            key={title}
            onClick={() =>
              a.go("jobs", {
                filter:
                  { 待执行: "due", 需核对: "review", "24h 有进展": "observed" }[
                    title
                  ] || "all",
              })
            }
          >
            <b>{n}</b>
            <small>{title}</small>
          </button>
        ))}
      </div>
      <div className="actions">
        <Button
          variant="primary"
          icon={CalendarPlus}
          onClick={() => a.go("plan")}
        >
          安排消息
        </Button>
        <Control />
      </div>
    </section>
  );
}
function MetersList({
  mode = "session",
  limit = 5,
  rows,
  sortBy = "total",
  scopeName,
}) {
  const a = useApp(),
    l = a.ledger,
    items = group(rows || l.events, (e) =>
      mode === "session"
        ? e[1]
        : mode === "model"
          ? compactModel(e[2])
          : e.bill.provider,
    );
  const field = sortBy === "out" ? "output" : sortBy;
  if (field !== "total")
    items.sort((a, b) => (b[field] ?? -1) - (a[field] ?? -1));
  return (
    <div className="rank">
      {items.slice(0, limit).map((v, i) => {
        const title =
          mode === "session" ? l.meta[v.key]?.[0] || "未命名会话" : v.key;
        return (
          <button
            key={v.key}
            onClick={() => {
              if (a.dialog) a.close();
              a.modal(
                mode === "session" ? "会话用量" : "用量构成",
                <Inspect
                  title={title}
                  items={v.events}
                  scopeName={scopeName}
                  id={mode === "session" ? v.key : null}
                />,
                { wide: true },
              );
            }}
          >
            <span className="ord">{pad(i + 1)}</span>
            <span className="rankTitle">
              <b data-clipped={title}>{title}</b>
              {mode === "session" && v.shares.matched > 0 && (
                <small className="rankExtra">
                  <ShareInline stats={v.shares} />
                </small>
              )}
              {mode !== "session" && (
                <small className="rankExtra">
                  {fmt(v.count)} 笔 · 命中 {cachePercent(v.rate)}
                </small>
              )}
              <i>
                <i
                  style={{
                    width:
                      ((v[field] ?? 0) / (items[0][field] || 1)) * 100 + "%",
                    background: "var(--c" + (i % 5) + ")",
                  }}
                />
              </i>
            </span>
            <span className="rankValue">
              <b>{metricText(v[field], sortBy, l.fx)}</b>
              <small>
                {sortBy === "total"
                  ? "API " + l.money(v.cost)
                  : metricLabel(sortBy)}
              </small>
            </span>
            <ChevronRight />
          </button>
        );
      })}
      {!items.length && (
        <small className="mutedRow">
          {l.data ? "这个时段暂无用量" : "正在核对用量…"}
        </small>
      )}
    </div>
  );
}
function OverviewStats() {
  const a = useApp(),
    l = a.ledger,
    all = l.total;
  const [k, metric] = useState("total"),
    [bounds, select] = useState(null);
  useEffect(() => select(null), [l.span]);
  const x = k === "net" ? "total" : k;
  const shown =
    k === "net" ? (all.unknown ? null : all.total - all.cached) : all.total;
  const options = [
    [
      "total",
      k === "net" ? "非缓存用量" : "Tokens",
      short(shown),
      "输入与输出之和，默认包含缓存读取。可在下方排除缓存，查看其余用量。",
    ],
    [
      "cache",
      "缓存命中率",
      cachePercent(all.rate),
      "按输入量加权，缓存读取的 Tokens 占全部输入的比例。",
    ],
    [
      "member",
      "订阅成本估算",
      l.money(all.member),
      "按已核实的月度基准或本机校准的周额度占比分摊。缺少依据的记录不计入。这是用量估值，不会按此金额扣款。",
    ],
    [
      "cost",
      "API 估值",
      l.money(all.cost),
      "全部已知单价的用量按标准 API 单价计价。与订阅成本估算分开比较，请勿相加。",
    ],
    [
      "hits",
      "HTTP 响应",
      fmt(l.http.length),
      "只统计本机已记录状态码的 HTTP 响应，可能包含错误和重试。与用量记录条数不同。",
    ],
  ];
  const records = k === "hits" ? l.http : l.events;
  const toRecords = (b, step) => {
    const bounds = [b.from, b.to];
    if (k === "hits") a.go("requests", { tab: "http", bounds });
    else
      a.go("realtime", {
        source: "codex",
        span: l.span,
        metric: k,
        view: "bars",
        bounds,
        step,
        at: l.at,
        origin: "home",
      });
  };
  function choose(key) {
    metric(key);
    select(null);
  }
  return (
    <section className="tile overviewStats">
      <div className="statTabs" role="group" aria-label="分时统计指标">
        {options.map(([key, label, value, info]) => (
          <button
            key={key}
            type="button"
            data-metric={key}
            data-help={info}
            aria-pressed={key === x}
            onClick={() => choose(key)}
          >
            <span>{label}</span>
            <b>{l.data ? value : "—"}</b>
          </button>
        ))}
      </div>
      {l.data ? (
        <Distribution
          key={l.span}
          records={records}
          metric={k}
          span={l.span}
          at={l.at}
          from={l.from}
          summary={all}
          selection={bounds}
          onSelect={select}
          onOpen={toRecords}
          toggleTokens={() => choose(k === "net" ? "total" : "net")}
        />
      ) : (
        <div className="chartWait">
          {l.error ? "请重新读取本机数据" : "正在读取本机用量…"}
          {!l.error && <div className="loadingTrack" />}
        </div>
      )}
    </section>
  );
}
function LivePanel() {
  const { ledger: l } = useApp();
  return (
    <Pulse
      rows={l.data?.events}
      compact
      unavailable={!!l.error}
      loading={!l.data && !l.error}
      partial={!!(l.data?.backfill || l.data?.skipped || l.data?.more)}
    />
  );
}
export function Home() {
  const a = useApp(),
    l = a.ledger;
  return (
    <div className="scroll">
      <div className="kbody usageHome">
        <Allowance />
        <div className="lineBar">
          <Range full />
          <ShareTrigger
            liveHome
            title={spans[l.span]}
            stats={l.total.shares}
            rows={l.events}
          />
          <Source />
        </div>
        {l.error && <ErrorBox message={l.error} />}
        <div className="summaryGrid">
          <OverviewStats />
          <div className="liveSide">
            <LivePanel />
            <Watch />
          </div>
          <section className="tile sessionHighlights">
            <div className="cap">
              <h3>会话用量</h3>
              <button className="jump" onClick={() => a.go("sessions")}>
                查看全部 <ArrowUpRight />
              </button>
            </div>
            <MetersList />
          </section>
          <section className="tile modelHighlights">
            <div className="cap">
              <h3>模型分布</h3>
              <button className="jump" onClick={() => a.go("models")}>
                模型与渠道 <ArrowUpRight />
              </button>
            </div>
            <MetersList mode="model" />
          </section>
        </div>
      </div>
    </div>
  );
}
export function Mini() {
  const a = useApp(),
    l = a.ledger;
  const daily = useMemo(
    () =>
      l.data
        ? sum(l.data.events.filter((e) => e[0] >= since("today", l.at)))
        : null,
    [l.data, l.at],
  );
  return (
    <div className="scroll">
      <div className="kbody miniBody desklet">
        {l.error && <ErrorBox message={l.error} />}
        <Allowance compact />
        <LivePanel />
        <button
          className="miniTotals"
          data-help="查看今天的实时记录"
          onClick={() => a.go("realtime", { source: "codex", span: "today" })}
        >
          <span>
            今日 Tokens<b>{short(daily?.total)}</b>
          </span>
          <span>
            缓存命中率<b>{cachePercent(daily?.rate)}</b>
          </span>
          <span>
            {daily?.matched ? "订阅成本估算" : "API 估值"}
            <b>{l.money(daily?.matched ? daily.member : daily?.cost)}</b>
          </span>
          <ChevronRight />
        </button>
        <Watch />
        <Source />
      </div>
    </div>
  );
}
export function JumpSession({ id, showLog = false }) {
  const a = useApp(),
    name = a.ledger.meta[id]?.[0],
    child = a.ledger.meta[id]?.[3];
  function go(page) {
    a.close();
    a.go(page, {
      query: id,
      target: { id, name },
      ...(page === "auto" ? { target: { id, name, missing: true } } : {}),
    });
  }
  return (
    <div className="row wrap">
      <Button
        icon={SquareArrowOutUpRight}
        onClick={() => a.plan("openUsage", { id })}
      >
        打开原会话
      </Button>
      {showLog && (
        <Button
          icon={Activity}
          onClick={() => {
            a.close();
            a.go("realtime", {
              source: "codex",
              span: a.ledger.span,
              thread: id,
            });
          }}
        >
          会话波形
        </Button>
      )}
      {showLog && (
        <Button
          icon={Rows3}
          onClick={() => {
            a.close();
            a.go("requests", { thread: id });
          }}
        >
          会话日志
        </Button>
      )}
      {!child && (
        <>
          <Button icon={ShieldCheck} onClick={() => go("auto")}>
            续跑规则
          </Button>
          <Button icon={CalendarPlus} onClick={() => go("plan")}>
            安排消息
          </Button>
        </>
      )}
    </div>
  );
}
function Inspect({ title, items, id, scopeName }) {
  const a = useApp(),
    l = a.ledger,
    g = sum(items),
    all = id ? l.data?.events.filter((e) => e[1] === id) : null,
    shareWindows = all
      ? windows.filter((k) =>
          all.some((e) => e.bill?.portion?.[k]?.cycle?.plan),
        )
      : [];
  return (
    <div className="stack">
      <div className="row spread wrap">
        <h3>{title}</h3>
        <Badge>
          {scopeName ? spans[l.span] + " · " + scopeName : spans[l.span]}
        </Badge>
      </div>
      <div className="triple">
        {[
          ["消耗 Tokens", fmt(g.total)],
          ["缓存命中率", cachePercent(g.rate)],
          ["API 估值", l.money(g.cost)],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <ShareDetail stats={g.shares} title="所选时段 · 额度占比估算" />
      {g.officialCount > 0 && (
        <KV
          label={
            "订阅成本估算 · " +
            g.matched +
            "/" +
            g.officialCount +
            " 笔官方记录"
          }
        >
          {l.money(g.member)}
        </KV>
      )}
      {g.saved > 0 && <KV label="缓存少计 · API 估值">{l.money(g.saved)}</KV>}
      {g.total > 0 && (
        <div className="composition">
          {[g.input - g.cached, g.cached, g.output].map((v, i) => (
            <i
              key={i}
              style={{
                width: (100 * v) / g.total + "%",
                background: "var(--c" + i + ")",
              }}
            />
          ))}
        </div>
      )}
      <small>
        {g.unknown
          ? "缓存信息不完整 · 总输入 " + fmt(g.input)
          : "新增输入 " +
            fmt(g.input - g.cached) +
            " · 缓存 " +
            fmt(g.cached)}{" "}
        · 输出 {fmt(g.output)}
      </small>
      {all ? (
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>周期</th>
                <th>Tokens</th>
                <th>缓存命中率</th>
                <th>API 估值</th>
                <th>订阅成本估算</th>
                {shareWindows.map((k) => (
                  <th
                    key={k}
                    data-help="按各笔所属的完整周期估算，跨期显示累计折合。"
                  >
                    占{k === "short" ? " 5 小时" : "周"}额度
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(spans).map(([k, v]) => {
                const z = sum(all.filter((e) => e[0] >= since(k, l.at)));
                return (
                  <tr key={k}>
                    <td>{v}</td>
                    <td>{short(z.total)}</td>
                    <td>{cachePercent(z.rate)}</td>
                    <td>{l.money(z.cost)}</td>
                    <td>{l.money(z.member)}</td>
                    {shareWindows.map((k) => (
                      <td key={k} data-help={shareNotes(z.shares)}>
                        {scopeLabel(z.shares[k])}{" "}
                        {z.shares[k].mixed && !z.shares[k].active
                          ? ""
                          : portionText(scopedValue(z.shares[k]))}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <MetersList rows={items} limit={10} />
      )}
      {id && (
        <>
          <h3>本时段使用的模型</h3>
          {group(items, (e) => e[2] || "未记录").map((x) => (
            <KV key={x.key} label={x.key}>
              {short(x.total)} · {l.money(x.cost)}
            </KV>
          ))}
          <JumpSession id={id} showLog />
        </>
      )}
      {g.missing > 0 && (
        <small className="warnText">
          {g.missing} 条用量缺少可用的单价或缓存数据，未计入估值。
        </small>
      )}
    </div>
  );
}
function LogDetail({ r, http }) {
  const { ledger: l } = useApp();
  const [t, id, m, i, c, o, extra, effort] = r;
  return (
    <div className="stack">
      <strong>{l.meta[id]?.[0]}</strong>
      <KV label="本机时间">{date(t, true)}</KV>
      <KV label="模型">
        {m || "未记录"} {effort || ""}
      </KV>
      {http ? (
        <>
          <KV label="连接">{routes[o]} · POST /responses</KV>
          <KV label="HTTP 状态码">{i}</KV>
          <KV label="准备到响应头">
            {c == null ? "无唯一配对" : fmt(c) + " ms"}
          </KV>
          <small>
            来自 Codex 本机 HTTP
            诊断记录。耗时由同一会话、同一轮次内唯一配对的请求准备和响应头时间估算。首字时间、生成速度及最终执行结果无法从这条记录确认。
          </small>
        </>
      ) : (
        <>
          <KV label="输入">{fmt(i)}</KV>
          <KV label="其中缓存">{fmt(c)}</KV>
          <KV label="输出">{fmt(o)}</KV>
          <KV label="其中推理">{fmt(extra)}</KV>
          <KV label="渠道">{r.bill.provider}</KV>
          <MembershipDetail bill={r.bill} fx={l.fx} />
          <KV label="缓存命中率">
            {cachePercent(i && c != null ? c / i : null)}
          </KV>
          <KV label={r.bill.long ? "API 估值 · 长上下文" : "API 估值"}>
            {l.money(r.bill.api)}
          </KV>
          <small>
            这条记录来自累计用量的变化，可能包含多个请求。模型以本机会话事件为准。
          </small>
        </>
      )}
      <JumpSession id={id} />
    </div>
  );
}
function Shell({ children, full = true }) {
  const a = useApp(),
    l = a.ledger;
  return (
    <div className="scroll">
      <div className="kbody">
        <div className="lineBar">
          <Range full={full} />
          <Source />
        </div>
        {l.error && <ErrorBox message={l.error} />}
        {!l.data && !l.error ? <Load msg="正在读取本机记录…" /> : children}
      </div>
    </div>
  );
}
export function Requests() {
  const a = useApp(),
    l = a.ledger,
    [tab, select] = useState(a.route.tab || "http"),
    [limit, more] = useState(60),
    [q, set] = useState(""),
    [status, filter] = useState("all"),
    [bounds, cut] = useState(a.route.bounds),
    [model, pick] = useState("*");
  const [thread, setThread] = useState(a.route.thread),
    [route, chooseRoute] = useState("*");
  const http = tab === "http",
    src = http ? l.http : l.events;
  useEffect(() => {
    more(60);
  }, [tab, q, status, bounds, l.span, model, route, thread]);
  const initial = useRef(l.span);
  useEffect(() => {
    if (l.span !== initial.current) cut(null);
  }, [l.span]);
  const list = src.filter(
    (e) =>
      (!thread || e[1] === thread) &&
      (!http || route === "*" || route === e[5]) &&
      (!bounds || (e[0] >= bounds[0] && e[0] < bounds[1])) &&
      (model === "*" || model === e[2]) &&
      (!http ||
        status === "all" ||
        (status === "error" ? e[3] >= 400 : e[3] === +status)) &&
      [e[1], l.meta[e[1]]?.[0], e[2], http ? routes[e[5]] : e[7]]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const types = Array.from(
    new Set(src.map((e) => e[2]).filter(Boolean)),
  ).sort();
  const sample = list
    .filter((e) => e[4] != null)
    .map((e) => e[4])
    .sort((x, y) => x - y);
  const delay = (q) =>
    sample.length ? fmt(sample[Math.ceil(sample.length * q) - 1]) + " ms" : "—";
  const stats = !http ? sum(list) : null;
  return (
    <Shell>
      <section className="tile logbook">
        <div className="cap">
          <Tabs
            label="记录来源"
            list={[
              ["http", "HTTP 请求", l.http.length],
              ["token", "Token 用量", l.events.length],
            ]}
            value={tab}
            onChange={(v) => {
              select(v);
              pick("*");
            }}
          />
          <Hint text="两个来源没有可靠的一一对应编号，分开展示。HTTP 200 只能确认响应头状态。" />
          <span className="fill" />
          {!http && (
            <ShareTrigger title="用量记录" rows={list} stats={stats.shares} />
          )}
          <small>{fmt(list.length)} 条</small>
        </div>
        <div className="filters">
          <SearchBox
            value={q}
            onChange={set}
            placeholder="搜索会话、模型或 ID"
          />
          <Select
            aria-label="日志模型"
            value={model}
            options={{
              "*": "全部模型",
              ...Object.fromEntries(types.map((m) => [m, m])),
            }}
            onChange={pick}
          />
          {http && (
            <Select
              aria-label="连接类型"
              options={{ "*": "所有连接", ...routes }}
              value={route}
              onChange={chooseRoute}
            />
          )}
          {http && (
            <Select
              aria-label="状态码"
              value={status}
              options={{
                all: "全部状态",
                error: "所有错误",
                ...Object.fromEntries(
                  Array.from(new Set(src.map((e) => e[3]))).map((x) => [
                    x,
                    "HTTP " + x,
                  ]),
                ),
              }}
              onChange={filter}
            />
          )}
        </div>
        {thread && (
          <button className="subtle" onClick={() => setThread(null)}>
            {l.meta[thread]?.[0] || "指定会话"} · 清除筛选 ×
          </button>
        )}
        <div className="logStats">
          {(http
            ? [
                ["错误响应", list.filter((e) => e[3] >= 400).length + " 条"],
                ["耗时样本", sample.length + " 条"],
                ["至响应头中位数", delay(0.5)],
                ["至响应头 P95", delay(0.95)],
              ]
            : [
                ["Tokens", short(stats.total)],
                ["缓存命中率", percent(stats.rate)],
                ["输出", short(stats.output)],
                ["API 估值", l.money(stats.cost)],
              ]
          ).map(([name, value]) => (
            <div key={name}>
              <small>{name}</small>
              <b>{value}</b>
            </div>
          ))}
        </div>
        {bounds && (
          <button className="subtle" onClick={() => cut(null)}>
            {date(bounds[0])} 至 {date(bounds[1])} · 清除筛选 ×
          </button>
        )}
        <div className="tableWrap">
          <table className="dataTable">
            <thead>
              <tr>
                {(http
                  ? ["响应时间", "会话", "连接", "模型", "HTTP", "至响应头"]
                  : [
                      "记录时间",
                      "会话",
                      "模型",
                      "新增输入",
                      "缓存",
                      "输出",
                      "API 估值",
                      "额度占比",
                    ]
                ).map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((r, n) => {
                const [t, id, m, i, c, o] = r;
                const open = () =>
                  a.modal(
                    http ? "HTTP 响应详情" : "用量记录",
                    <LogDetail r={r} http={http} />,
                  );
                return (
                  <tr
                    key={id + t + n}
                    onClick={open}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") open();
                    }}
                    tabIndex={0}
                  >
                    <td data-help={date(t, true)}>
                      {t < since("today", l.at) ? date(t, true) : time(t, true)}
                    </td>
                    <td className="nameCell" data-clipped={l.meta[id]?.[0]}>
                      {l.meta[id]?.[0]}
                    </td>
                    {http && <td>{routes[o]}</td>}
                    <td data-help={m}>{compactModel(m)}</td>
                    {http ? (
                      <>
                        <td>
                          <Badge tone={i >= 400 ? "red" : "green"}>{i}</Badge>
                        </td>
                        <td>
                          {c == null
                            ? "—"
                            : c < 1000
                              ? c + " ms"
                              : (c / 1000).toFixed(2) + " s"}
                        </td>
                      </>
                    ) : (
                      <>
                        <td>{fmt(c == null ? null : i - c)}</td>
                        <td>
                          <Hits i={i} c={c} />
                        </td>
                        <td>{fmt(o)}</td>
                        <td>{l.money(r.bill.api)}</td>
                        <td className="portionColumn">
                          <ShareCell bill={r.bill} />
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!list.length && (
          <Empty>
            {l.data?.httpNote && http
              ? l.data.httpNote
              : "此范围没有匹配的本机记录"}
          </Empty>
        )}
        {limit < list.length && (
          <Button onClick={() => more(limit + 80)}>显示更多</Button>
        )}
        <small>
          {http
            ? "仅显示可归属当前会话的本机 HTTP 响应。至响应头为配对估计，首字延迟未知。"
            : "本机累计用量的增量。一次增量可能覆盖多次请求。"}{" "}
          点击任一行查看依据。
        </small>
      </section>
    </Shell>
  );
}
export function Sessions() {
  const a = useApp(),
    l = a.ledger,
    [q, set] = useState(""),
    [sort, order] = useState("total"),
    [limit, more] = useState(40);
  const list = group(l.events, (e) => e[1])
    .filter((x) =>
      [l.meta[x.key]?.[0], x.key, ...new Set(x.events.map((e) => e[2]))]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
    )
    .sort((x, y) =>
      windows.includes(sort)
        ? (scopedValue(y.shares[sort]) ?? -1) -
          (scopedValue(x.shares[sort]) ?? -1)
        : y[sort] - x[sort],
    );
  const entryRows = useMemo(
    () => (q.trim() ? list.flatMap((s) => s.events) : l.events),
    [q, l.events],
  );
  const shareSummary = useMemo(() => rollup(entryRows), [entryRows]);
  return (
    <Shell>
      <section className="tile logbook">
        <div className="filters">
          <SearchBox
            value={q}
            onChange={set}
            placeholder="搜索会话、ID 或模型"
          />
          <Select
            aria-label="会话排序"
            options={{
              total: "用量最多",
              ...(l.total.shares.short.eligible || sort === "short"
                ? { short: "占 5 小时额度最多" }
                : {}),
              ...(l.total.shares.week.eligible || sort === "week"
                ? { week: "占周额度最多" }
                : {}),
              cost: "估值最高",
              last: "最近活动",
            }}
            value={sort}
            onChange={order}
          />
        </div>
        <div className="sessionShareLine">
          <small>
            {list.length} 个会话 · {fmt(list.reduce((n, s) => n + s.total, 0))}{" "}
            Tokens
          </small>
          <ShareTrigger
            stats={shareSummary}
            rows={entryRows}
            title={q.trim() ? "搜索结果" : spans[l.span]}
          />
        </div>
        {list.slice(0, limit).map((s, i) => {
          const [name, provider, , child] = l.meta[s.key] || ["未命名会话"],
            m = s.events[0][2];
          return (
            <button
              key={s.key}
              className={
                "sessionRow" + (shareSummary.official ? " hasPortion" : "")
              }
              onClick={() =>
                a.modal(
                  "会话用量",
                  <Inspect title={name} items={s.events} id={s.key} />,
                  { wide: true },
                )
              }
            >
              <span className="ord">{pad(i + 1)}</span>
              <span className="grow">
                <b data-clipped={name}>{name}</b>
                <small>
                  {child ? "子代理 · " : ""}
                  {date(s.last)} ·{" "}
                  {new Set(s.events.map((r) => r.bill.provider)).size > 1
                    ? "多渠道"
                    : s.events[0].bill.provider}{" "}
                  · {compactModel(m)}
                </small>
              </span>
              <span className="rankValue">
                <small>Tokens</small>
                <b>{short(s.total)}</b>
              </span>
              {shareSummary.official > 0 && (
                <span className="sessionPortion">
                  <ShareCell stats={s.shares} session />
                </span>
              )}
              <span className="rankValue sessionHit">
                <small>缓存命中率</small>
                <b>{cachePercent(s.rate)}</b>
              </span>
              <span className="rankValue sessionPrice">
                <small>订阅成本估算</small>
                <b>{l.money(s.member)}</b>
              </span>
              <span className="rankValue sessionPrice">
                <small>API 估值</small>
                <b>{l.money(s.cost)}</b>
              </span>
              <ChevronRight />
            </button>
          );
        })}
        {!list.length && <Empty>没有符合条件的用量记录</Empty>}
        {limit < list.length && (
          <Button onClick={() => more(limit + 40)}>查看更多</Button>
        )}
      </section>
    </Shell>
  );
}
export function Models() {
  const a = useApp(),
    l = a.ledger,
    [value, set] = useState(String(l.sub.fx)),
    [long, setLong] = useState("short");
  return (
    <Shell>
      <div className="pair">
        <section className="tile">
          <div className="cap">
            <h3>模型用量</h3>
            <Hint text="根据会话上下文中的模型记录归类，同一模型合并显示。" />
          </div>
          <MetersList mode="model" limit={60} />
        </section>
        <section className="tile">
          <div className="cap">
            <h3>渠道分布</h3>
            <Hint text="按每次生成识别。优先保留显式渠道前缀，再从 Codex 额度窗口推断官方订阅。缺少依据时单列为待核实。" />
          </div>
          <MetersList mode="provider" limit={60} />
        </section>
      </div>
      <PlanPanel />
      <section className="tile">
        <div className="cap wrap">
          <h3>API 参考单价</h3>
          <small>USD / 百万 Tokens</small>
          <Tabs
            label="单次输入长度"
            value={long}
            onChange={setLong}
            list={[
              ["short", "≤ 272K"],
              ["long", "> 272K"],
            ]}
          />
          <span className="fill" />
          <Button
            onClick={() =>
              a.modal("雷达测评样本", <RadarDialog />, { wide: true })
            }
            icon={ArrowUpRight}
          >
            ModelDial 雷达样本
          </Button>
        </div>
        <div className="row wrap">
          <small>估值显示</small>
          <Button variant={!l.fx ? "active" : ""} onClick={() => l.currency(0)}>
            美元
          </Button>
          <label className="row">
            <small>1 USD = </small>
            <input
              className="fx"
              aria-label="美元兑换人民币参考汇率"
              type="number"
              placeholder="汇率"
              value={value}
              onChange={(e) => set(e.target.value)}
            />
            <small>元</small>
          </label>
          <Button
            disabled={!(+value > 0 && +value < 100)}
            onClick={() => l.currency(+value)}
            variant={l.fx ? "active" : ""}
          >
            按此汇率显示人民币
          </Button>
        </div>
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>模型</th>
                <th>新增输入</th>
                <th>缓存读取</th>
                <th>输出</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(rates).map(([m, r]) => (
                <tr key={m}>
                  <td>{m}</td>
                  {rateFor(m, long === "long" ? longThreshold + 1 : 1).map(
                    (n, i) => (
                      <td key={i}>{n}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          OpenAI 标准 API 费率 · 2026-12-21。单次输入含缓存超过 272,000
          时，整笔按长上下文计价。未计加速档和渠道优惠。缓存写入期限不明、缺少单价或无法判断阶梯的增量不估价。当前有{" "}
          {l.total.missing} 笔未计价。
        </small>
      </section>
    </Shell>
  );
}
function HourDetail({ bin, metric, label, close }) {
  const size = bin.rows;
  const codes =
    metric === "hits" ? Array.from(new Set(bin.records.map((e) => e[3]))) : [];
  return (
    <section className="timeSelection">
      <div className="cap">
        <strong>{label}</strong>
        <span className="lockFlag">已锁定</span>
        <span>{size} 条记录</span>
        <button className="jump" onClick={close}>
          收起
        </button>
      </div>
      {!size ? (
        <small>这个时段没有记录</small>
      ) : metric === "hits" ? (
        <div className="row wrap">
          {codes.map((code) => (
            <Badge key={code}>
              HTTP {code} · {bin.records.filter((e) => e[3] === code).length} 次
            </Badge>
          ))}
        </div>
      ) : (
        <MetersList rows={bin.records} sortBy={metric} scopeName={label} />
      )}
    </section>
  );
}
function HoursView({ metric, change }) {
  const { ledger: l } = useApp();
  const rows = metric === "hits" ? l.http : l.events;
  const {
    cells,
    grid,
    hours,
    days: weekly,
  } = useMemo(() => calendar(rows, metric), [rows, metric]);
  const [pin, choose] = useState(null);
  const fmtTime = (i) => pad(i) + ":00 – " + pad(i + 1) + ":00";
  function label(i) {
    if (i < 0) return "所选范围没有可用读数";
    if (i >= 192) return days[i - 192] + "全天";
    if (i >= 168) return "每天 " + fmtTime(i - 168);
    return days[Math.floor(i / 24)] + " " + fmtTime(i % 24);
  }
  const value = (i) => {
    const b = cells[i];
    if (!b) return "—";
    if (!b.rows) return "无记录";
    if (b.v == null)
      return metric === "member"
        ? "未分摊"
        : metric === "cost"
          ? "未计价"
          : "暂无读数";
    return metricText(b.v, metric, l.fx) + (b.missing ? " *" : "");
  };
  const labels = useMemo(() => cells.map((_, i) => label(i)), [cells]);
  const values = useMemo(
    () => cells.map((_, i) => value(i)),
    [cells, metric, l.fx],
  );
  const surface = useTimeCursor({ pin, grid, hours, weekly, labels, values });
  const portions = useMemo(
    () =>
      cells.map((b) =>
        metric === "hits" || !b.rows ? "" : shareLine(rollup(b.records)),
      ),
    [cells, metric],
  );
  const unit =
    metric === "hits"
      ? " 次响应"
      : metric === "total" || metric === "out"
        ? " Tokens"
        : "";
  function keys(i) {
    const b = cells[i];
    const amount = values[i] + (b.v == null ? "" : unit);
    const tip = labels[i] + " · " + amount;
    const summary =
      b.rows && metric !== "hits"
        ? amount + " · " + b.rows + " 条记录"
        : amount;
    return {
      "aria-label": tip,
      "aria-pressed": i === pin,
      "data-caption": labels[i],
      "data-help": [summary, portions[i]].filter(Boolean).join("\n"),
      onClick: () => choose(i === pin ? null : i),
      onKeyDown: (e) => {
        if (e.key === "Escape") {
          choose(null);
          return;
        }
        const dx = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: i < 168 ? -24 : -1,
          ArrowDown: i < 168 ? 24 : 1,
        }[e.key];
        if (!dx) return;
        const next = i + dx;
        const section = (x) => (x < 168 ? 0 : x < 192 ? 1 : 2);
        if (next < 0 || next >= 199 || section(next) !== section(i)) return;
        e.preventDefault();
        e.currentTarget
          .closest(".hoursView")
          ?.querySelector('[data-index="' + next + '"]')
          ?.focus();
      },
      "data-index": i,
    };
  }
  const detail = (i) =>
    i == null ? null : (
      <HourDetail
        bin={cells[i]}
        metric={metric}
        label={label(i)}
        close={() => {
          choose(null);
        }}
      />
    );
  const cell = (i) => {
    const v = cells[i].v;
    const intensity = v
      ? (0.16 + 0.84 * Math.sqrt(v / grid.high)) * 100 + "%"
      : "0%";
    return <button key={i} {...keys(i)} style={{ "--intensity": intensity }} />;
  };
  const part = (title) => (
    <div className="cap">
      <h3>{title}</h3>
      <small />
    </div>
  );
  return (
    <div className="hoursView" ref={surface}>
      <section className="tile heatTile">
        <div className="cap wrap">
          <h3>按星期和小时查看</h3>
          <Tabs
            label="时段分析指标"
            list={[
              ["total", "Tokens"],
              ["out", "输出"],
              ["hits", "HTTP 响应"],
              ["cost", "API 估值"],
              ["member", "订阅成本估算"],
            ]}
            value={metric}
            onChange={change}
          />
        </div>
        <div className="plotInfo">
          <span className="timeReadout" />
          <b className="timeAmount" />
          <span className="fill" />
          <small>本机时间 · 点击锁定明细</small>
        </div>
        <div className="heatGrid">
          <i />
          {Array.from({ length: 24 }, (_, i) => (
            <small className="hourLabel" key={i}>
              {i % 3 === 0 ? pad(i) : ""}
            </small>
          ))}
          {days.map((day, w) => [
            <small className="weekLabel" key={day}>
              {day}
            </small>,
            ...Array.from({ length: 24 }, (_, h) => cell(24 * w + h)),
          ])}
        </div>
        {cells.some((c) => c.missing) && (
          <small>* 部分记录缺少计价依据，金额只汇总有价格的部分。</small>
        )}
        {pin != null && pin < 168 && detail(pin)}
      </section>
      <div className="pair">
        <section className="tile hourSummary">
          {part("24 小时分布")}
          <div className="hbars">
            {cells.slice(168, 192).map((bin, h) => (
              <button key={h} {...keys(168 + h)}>
                <i
                  style={{
                    height: (100 * (bin.v ?? 0)) / (hours.high || 1) + "%",
                    background:
                      168 + h === hours.top ? "var(--blue)" : "var(--c1)",
                  }}
                />
                <small>{h % 4 ? "" : pad(h)}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="tile weekSummary">
          {part("按星期汇总")}
          {cells.slice(192).map((bin, w) => (
            <button className="weekday" key={w} {...keys(192 + w)}>
              <small>{days[w]}</small>
              <i>
                <i
                  style={{
                    width: (100 * (bin.v ?? 0)) / (weekly.high || 1) + "%",
                    background:
                      192 + w === weekly.top ? "var(--blue)" : "var(--c1)",
                  }}
                />
              </i>
              <b>{value(192 + w)}</b>
            </button>
          ))}
        </section>
      </div>
      {pin >= 168 && <div className="tile">{detail(pin)}</div>}
    </div>
  );
}
export function Hours() {
  const { ledger: l } = useApp(),
    [metric, change] = useState("total");
  return (
    <Shell>
      <HoursView key={l.span + metric} metric={metric} change={change} />
    </Shell>
  );
}
