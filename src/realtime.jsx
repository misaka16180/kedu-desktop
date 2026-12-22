import { ShareCell, ShareTrigger } from "./portion";
import { rollup } from "./shares";
import { Pulse } from "./pulse";
import { Distribution } from "./distribution";
import { X } from "lucide-react";
import { plans, rateFor, billTotal, reconcile } from "./valuation";
import { MembershipDetail, Hits, cachePercent } from "./membership";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  Pause,
  Play,
  ArrowUpRight,
  ChartColumn,
  ChevronDown,
  ChevronUp,
  Calculator,
  Info,
} from "lucide-react";
import {
  useApp,
  useTick,
  Button,
  Badge,
  Select,
  Tabs,
  SearchBox,
  KV,
  Empty,
  Load,
  ErrorBox,
  date,
  now,
  time,
} from "./core";
import { amount, fmt, short, compactModel, since, spans } from "./ledger";
import { JumpSession } from "./instrument";

function useReceipts(enabled, scope, refresh, revision) {
  const [state, put] = useState(null),
    [error, fail] = useState("");
  useEffect(() => {
    if (!enabled || !scope) return;
    let gone = false,
      timer,
      mark = null,
      full = 0,
      failures = 0,
      running = false;
    function schedule(ms) {
      clearTimeout(timer);
      if (!gone && !document.hidden) timer = setTimeout(load, ms);
    }
    async function load() {
      if (gone || running || document.hidden) return;
      running = true;
      try {
        if (now() - full > 90) mark = null;
        const fresh = await rpcFeed(scope, mark);
        if (gone || fresh.scope !== scope) return;
        if (fresh.error || fresh.stale)
          throw Error(fresh.error || "等待重新确认当前账号");
        if (!mark) full = now();
        mark = fresh.mark;
        failures = 0;
        fail("");
        if (!fresh.same) {
          put((prev) => {
            const merge = fresh.append && prev?.scope === scope;
            const rows = merge
              ? [...fresh.rows, ...prev.rows].sort(
                  (a, b) => b[0] - a[0] || b[13] - a[13],
                )
              : fresh.rows;
            return {
              scope,
              rows: rows.slice(0, 20000),
              limited:
                fresh.limited ||
                rows.length > 20000 ||
                !!(merge && prev.limited),
              skipped: fresh.skipped + (merge ? prev.skipped : 0),
            };
          });
        }
      } catch (e) {
        if (!gone) {
          fail(e.message);
          failures++;
          mark = null;
        }
      } finally {
        running = false;
        schedule(failures ? Math.min(30000, 3000 * failures) : 1500);
      }
    }
    function wake() {
      if (document.hidden) clearTimeout(timer);
      else schedule(0);
    }
    document.addEventListener("visibilitychange", wake);
    schedule(0);
    return () => {
      gone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [enabled, scope, refresh, revision]);
  useEffect(() => {
    if (!enabled) {
      put(null);
      fail("");
    }
  }, [enabled]);
  return [state?.scope === scope ? state : null, error];
}
import { rpc } from "./core";
const rpcFeed = (scope, mark) => rpc("plan", "ccfeed", { scope, mark });
const seconds = (ms) => (ms == null ? "—" : (ms / 1000).toFixed(1) + " s");
function convert(e, cc, proofs) {
  const [t, id, model, i, c, o] = e;
  const w = cc ? e[11] : e[9] || 0;
  const input = c == null || i < c + w ? null : i - c - w;
  const cost = cc ? e[6] : e.bill.api;
  const bill = cc
    ? proofs.get(e)
      ? { ...proofs.get(e), evidence: "官方代理回执与本机单次用量唯一匹配" }
      : {
          official: !!e[14],
          evidence: e[14]
            ? "官方代理回执，未唯一匹配到套餐"
            : "本机代理渠道记录",
        }
    : e.bill;
  const code = cc ? e[9] : null,
    ms = cc ? e[8] : null,
    first = cc ? e[7] : null;
  const speed =
    code >= 200 && code < 300 && o >= 100 && first != null && ms > first
      ? (o * 1000) / (ms - first)
      : null;
  const provider = cc ? e[10] : bill.provider;
  return {
    t,
    id,
    model: compactModel(model),
    bill,
    raw: model,
    provider,
    i,
    c,
    w,
    o,
    total: i + o,
    input,
    cost,
    ms,
    code,
    first,
    speed: speed && speed <= 10000 ? speed : null,
    mult: cc ? e[12] : null,
    single: cc || e[8],
    cc,
    key: cc ? "p" + e[13] : [id, t, i, c, o].join("|"),
  };
}
function summarize(rows) {
  let total = 0,
    cost = 0,
    missing = 0,
    input = 0,
    cached = 0,
    output = 0,
    write = 0,
    uncertain = 0,
    combined = 0;
  for (const r of rows) {
    total += r.total;
    input += r.i;
    output += r.o;
    cached += r.c || 0;
    write += r.w;
    if (r.cost == null) missing++;
    else cost += r.cost;
    if (r.input == null) uncertain++;
    if (!r.single) combined++;
  }
  return {
    total,
    cost: missing === rows.length ? null : cost,
    unknown: uncertain,
    missing,
    input,
    cached,
    output,
    write,
    combined,
    ...billTotal(rows.map((r) => r.bill)),
    shares: rollup(rows),
    rate: input && !uncertain ? cached / input : null,
    count: rows.length,
  };
}
function Currency({ fx, save }) {
  const a = useApp(),
    [v, set] = useState(String(a.ledger.sub.fx));
  return (
    <div className="stack">
      <p>按指定汇率换算美元估值。默认参考汇率为 6.80，可按实际情况调整。</p>
      <label className="row">
        <span>1 美元兑换</span>
        <input
          type="number"
          min="0.01"
          max="99"
          step="0.01"
          value={v}
          className="fx"
          onChange={(e) => set(e.target.value)}
        />
        元
      </label>
      <div className="row wrap">
        <Button
          onClick={() => {
            save(0);
            a.close();
          }}
        >
          显示美元
        </Button>
        <Button
          variant="primary"
          disabled={!(+v > 0 && +v < 100)}
          onClick={() => {
            save(+v);
            a.close();
          }}
        >
          按此汇率显示人民币
        </Button>
      </div>
      <small>
        同步用于总览、会话用量和模型与渠道页面。订阅实付、官方额度和渠道账单需另行核对。
      </small>
    </div>
  );
}
function Explain({ cc }) {
  return (
    <div className="stack">
      <h3>{cc ? "CC Switch · 本机代理记录" : "Codex · 本机会话记录"}</h3>
      {cc ? (
        <>
          <p>
            只读此电脑 CC Switch 已记录的 Codex 代理请求。仅纳入会话 ID
            能和当前账号未归档会话精确对应的记录。已导入的会话日志不重复加入。
          </p>
          <p>
            成本沿用代理记录的美元估值，包含记录中的渠道倍率。成功请求有首字计时、输出至少
            100 Tokens，且速度不超过 10,000 tok/s 时才显示速度。
          </p>
        </>
      ) : (
        <>
          <p>
            读取 Codex
            写到本机的生成用量。累计增量与单次生成计数一致时显示为单次用量，其他记录标注为增量，可能包含多次生成。
          </p>
          <p>
            新增输入、缓存读取和输出按「模型与渠道」里的静态单价计价。缺单价、缓存未知或没有单独写入价格时会提示未计价。会话事件无法确认首字时间或
            HTTP 状态。
          </p>
        </>
      )}
      <p>
        官方订阅由单次 Codex
        额度窗口推断。当前周期和窗口均相符，或记录含明确套餐时才折算。显式第三方渠道优先。代理视图仅对会话、模型、输入、缓存、输出和时间唯一对应的官方回执折算。
      </p>
      <p>
        订阅成本按本机周额度占比或已设置的基准分摊。可在「模型与渠道」查看依据。
      </p>
      <p>
        两种来源单独汇总。缓存属于输入，推理已包含在输出里。近 30
        天内只核对当前账号最多 480 个未归档会话。会话模式最多 32,000
        条，代理模式最多 20,000 条。
      </p>
      <small>
        本页可见时约每 1.5
        秒检查本机变化。新会话由会话列表核对后加入。首次打开会分批补齐。实际延迟还取决于数据源何时写入记录。
      </small>
    </div>
  );
}
function Receipt({ r, fx }) {
  const a = useApp(),
    rate = rateFor(r.model, r.i, r.single);
  return (
    <div className="stack">
      <h3>{a.ledger.meta[r.id]?.[0] || "原会话"}</h3>
      <div className="triple">
        <div>
          <small>{r.cc ? "渠道估值" : "API 估值"}</small>
          <b>{amount(r.cost, fx)}</b>
        </div>
        <div>
          <small>Tokens</small>
          <b>{fmt(r.total)}</b>
        </div>
        <div>
          <small>缓存命中率</small>
          <b>{cachePercent(r.i && r.c != null ? r.c / r.i : null)}</b>
        </div>
      </div>
      <KV label="时间">{date(r.t, true)}</KV>
      <KV label="记录来源">
        {r.cc
          ? "CC Switch · 代理请求"
          : r.single
            ? "Codex · 单次用量"
            : "Codex · 累计计数增量"}
      </KV>
      <KV label="模型">{r.raw || "未记录"}</KV>
      <KV label="渠道标识">{r.provider}</KV>
      <MembershipDetail bill={r.bill} fx={fx} />
      {r.bill.memberBasis ? (
        <small>
          按{r.bill.memberBasis === "previous" ? "上周同档参考" : "本机校准"}
          的周额度占比 × 月费 × 12 ÷ 52 折算。仅供比较。
        </small>
      ) : (
        r.bill.member != null && (
          <small>
            按标准 API 估值 ${r.bill.api.toFixed(6)} × 月费 $
            {r.bill.fee.toFixed(2)} ÷ 月度 API 等值 $
            {r.bill.monthlyEquivalent.toFixed(2)} 折算
            {fx ? "，按 " + fx + " 换算人民币" : ""}。
          </small>
        )
      )}
      <KV label="新增输入 / 输出">
        {fmt(r.input)} / {fmt(r.o)}
      </KV>
      <KV label="缓存读取 / 写入">
        {fmt(r.c)} / {fmt(r.w)}
      </KV>
      {r.cc ? (
        <>
          <KV label="HTTP 状态">{r.code ?? "—"}</KV>
          <KV label="首字 / 总耗时">
            {seconds(r.first)} / {seconds(r.ms)}
          </KV>
          <KV label="生成速度">
            {r.speed ? Math.round(r.speed) + " tok/s" : "—"}
          </KV>
          <KV label="渠道倍率">{r.mult != null ? r.mult + "×" : "未记录"}</KV>
        </>
      ) : rate && r.cost != null ? (
        <div className="priceLines">
          <small>
            标准 API ·{" "}
            {r.bill.long ? "长上下文（单次输入超过 272K）" : "常规上下文"}
          </small>
          {[
            ["新增输入", r.input],
            ["缓存读取", r.c],
            ["输出", r.o],
          ].map(([n, v], i) => (
            <KV key={n} label={n}>
              {fmt(v)} × ${rate[i]} / 百万 = ${((v * rate[i]) / 1e6).toFixed(6)}
            </KV>
          ))}
        </div>
      ) : null}
      <small>
        {r.cost == null
          ? "缺少可核对的定价或用量，未计入成本。"
          : "美元估值 $" +
            r.cost.toFixed(7) +
            (fx ? " · 按 " + fx + " 换算" : "") +
            " · 不代表订阅实际扣费"}
      </small>
      <JumpSession id={r.id} />
    </div>
  );
}
export function Realtime() {
  const a = useApp(),
    l = a.ledger,
    scope = a.live.scope;
  const [src, change] = useState(
      a.route.source || (localStorage.keduLiveSource === "cc" ? "cc" : "codex"),
    ),
    cc = src === "cc";
  const [span, period] = useState(a.route.span || "today"),
    [metric, measure] = useState(a.route.metric || "total"),
    [filter, find] = useState(""),
    [thread, setThread] = useState(a.route.thread || ""),
    [provider, setProvider] = useState(a.route.provider || "*"),
    [model, setModel] = useState("*"),
    [status, setStatus] = useState("*");
  const fx = l.fx,
    [limit, more] = useState(75),
    [bounds, select] = useState(a.route.bounds || null),
    [chart, expand] = useState(true),
    [split, details] = useState(false);
  const table = useRef(),
    stamp = useTick(5000);
  const revision = useMemo(() => Object.keys(l.meta).sort().join(), [l.meta]);
  const [feed, error] = useReceipts(
    cc && !a.hidden && !!l.data,
    scope,
    a.refreshKey,
    revision,
  );
  const source = cc ? feed?.rows : l.data?.events;
  const proofs = useMemo(
    () => (cc && source ? reconcile(source, l.data?.events || []) : null),
    [cc, source, l.data],
  );
  const items = useMemo(
    () =>
      source?.filter((e) => l.meta[e[1]]).map((r) => convert(r, cc, proofs)) ||
      [],
    [source, l.meta, cc, proofs],
  );
  // Selection takes a snapshot of this source; moving time must never
  // silently change the period whose receipts the user is comparing.
  const [view, setView] = useState(a.route.view || "wave");
  const [step, remember] = useState(a.route.step || 0);
  const [horizon, setHorizon] = useState(a.route.horizon || 900);
  const billingKey = [
    scope,
    l.sub.plan,
    l.sub.fee,
    l.sub.week,
    l.sub.short,
  ].join("|");
  const [frozen, freeze] = useState(() =>
    a.route.bounds
      ? { items, at: a.route.at ?? now(), key: billingKey, reason: "pick" }
      : null,
  );
  const prevKey = useRef(billingKey);
  const paused = frozen?.key === billingKey ? frozen : null;
  useEffect(() => {
    if (prevKey.current === billingKey) return;
    prevKey.current = billingKey;
    freeze(null);
    setThread("");
    select(null);
    table.current?.scrollTo(0, 0);
  }, [billingKey]);
  const at = paused?.at ?? Math.max(l.at, stamp, items[0]?.t || 0),
    from = since(span, at);
  const records = paused?.items || items;
  const all = useMemo(
    () => records.filter((r) => r.t >= from && r.t <= at),
    [records, from, at],
  );
  const matched = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (
      model === "*" &&
      provider === "*" &&
      status === "*" &&
      !query &&
      !thread
    )
      return records;
    return records.filter(
      (r) =>
        (!thread || r.id === thread) &&
        (model === "*" || r.model === model) &&
        (provider === "*" ||
          r.provider === provider ||
          (provider === "@pending" &&
            r.bill.official &&
            r.bill.member == null) ||
          (provider === "@other" && !r.bill.official) ||
          (provider === "@priced" && r.bill.member != null)) &&
        (status === "*" ||
          r.code === +status ||
          (status === "err" && r.code >= 400)) &&
        (!query ||
          [r.id, l.meta[r.id]?.[0], r.raw, r.provider, plans[r.bill.plan]?.name]
            .join(" ")
            .toLowerCase()
            .includes(query)),
    );
  }, [records, model, provider, status, filter, l.meta, thread]);
  const data = useMemo(
    () =>
      matched === records
        ? all
        : matched.filter((r) => r.t >= from && r.t <= at),
    [matched, records, all, from, at],
  );
  const subset = useMemo(
    () =>
      bounds
        ? matched.filter(
            (r) => r.t >= bounds[0] && r.t < bounds[1] && r.t <= at,
          )
        : data,
    [data, matched, bounds, at],
  );
  const s = useMemo(() => summarize(subset), [subset]);
  const chartSummary = useMemo(
    () => (bounds && view === "bars" ? summarize(data) : s),
    [data, bounds, s, view],
  );
  const options = (field, placeholder) => ({
    "*": placeholder,
    ...Object.fromEntries(
      Array.from(new Set(records.map((r) => r[field]).filter((v) => v != null)))
        .sort()
        .map((m) => [m, m]),
    ),
  });
  const latest = matched[0]?.t;
  const unavailable = cc ? error : l.error;
  const notice = cc
    ? feed?.limited
      ? "已达 2 万条上限"
      : feed?.skipped
        ? "部分字段未识别"
        : "仅含匹配到会话的代理请求"
    : l.data?.backfill
      ? "正在补齐历史"
      : l.data?.skipped
        ? "部分会话记录不完整"
        : "本机生成记录";
  function top() {
    more(75);
    table.current?.scrollTo(0, 0);
  }
  function chooseRange(b) {
    if (!b) {
      select(null);
      if (paused?.reason === "pick") freeze(null);
    } else {
      const anchor = paused?.at ?? Math.max(now(), at);
      if (!paused)
        freeze({ items, at: anchor, key: billingKey, reason: "pick" });
      select([b[0], Math.min(b[1], anchor + 1)]);
    }
    top();
  }
  function reset() {
    setProvider("*");
    setModel("*");
    setStatus("*");
    find("");
    setThread("");
    chooseRange(null);
  }
  function switchFeed(v) {
    if (src === v) return;
    change(v);
    localStorage.keduLiveSource = v;
    reset();
    freeze(null);
  }
  function toggle() {
    if (paused) {
      freeze(null);
      select(null);
      top();
    } else
      freeze({
        items,
        at: Math.max(now(), at),
        key: billingKey,
        reason: "button",
      });
  }
  function mode(v) {
    if (v !== view) {
      setView(v);
      chooseRange(null);
    }
    expand(true);
  }
  function chooseMetric(k) {
    expand(true);
    measure(k);
  }
  useEffect(() => {
    top();
  }, [filter, model, provider, status, span, src]);
  const stat = [
    [
      "total",
      metric === "net"
        ? "非缓存 Tokens"
        : metric === "out"
          ? "输出 Tokens"
          : "Tokens",
      short(
        metric === "net"
          ? s.unknown
            ? null
            : s.total - s.cached
          : metric === "out"
            ? s.output
            : s.total,
      ),
      metric === "net" || metric === "out"
        ? "合计 " + short(s.total)
        : "输出 " + short(s.output),
    ],
    ["cache", "缓存命中率", cachePercent(s.rate), "命中 " + short(s.cached)],
    [
      "member",
      "订阅成本估算",
      amount(s.member, fx),
      s.officialCount
        ? s.matched + " / " + s.officialCount + " 笔官方"
        : "无可分摊记录",
    ],
    [
      "cost",
      cc ? "渠道估值" : "API 估值",
      amount(s.cost, fx),
      s.missing
        ? s.missing + " 条未计价"
        : fx
          ? "参考汇率 " + fx.toFixed(2)
          : "美元计价",
    ],
    [
      "count",
      cc ? "请求数" : "用量记录",
      fmt(s.count),
      cc
        ? subset.filter((r) => r.code >= 400).length + " 条错误响应"
        : s.combined
          ? "含 " + s.combined + " 条累计增量"
          : "单次生成",
    ],
  ];
  const currentMetric = ["net", "out"].includes(metric) ? "total" : metric;
  const switcher = (
    <Tabs
      label="图表类型"
      cls="graphSwitch"
      list={[
        ["wave", "实时波形"],
        ["bars", "分时统计"],
      ]}
      value={view}
      onChange={mode}
    />
  );
  const snap = paused?.at;
  const scopeLabel = bounds
    ? date(bounds[0], true) +
      " – " +
      (new Date(bounds[0] * 1000).toDateString() ===
      new Date((bounds[1] - 1) * 1000).toDateString()
        ? time(bounds[1] - 1, true)
        : date(bounds[1] - 1, true))
    : "";
  return (
    <div className="scroll liveScroll">
      <div className="kbody realtime">
        <div className="lineBar">
          <Tabs
            label="用量来源"
            value={src}
            list={[
              ["codex", "Codex 独立统计"],
              ["cc", "CC Switch"],
            ]}
            onChange={switchFeed}
          />
          <button
            className="dataNote"
            onClick={() => a.modal("统计依据", <Explain cc={cc} />)}
          >
            <Info />
            {notice}
          </button>
          <span className="fill" />
          {l.sub.fee != null && (
            <button
              className="planChip"
              data-help="查看订阅成本估算与套餐对比"
              onClick={() => a.go("models")}
            >
              {l.sub.name} · {amount(l.sub.fee, l.sub.fx)}/月
            </button>
          )}
          <Button
            variant="ghost"
            icon={Calculator}
            onClick={() =>
              a.modal("成本显示", <Currency fx={fx} save={l.currency} />)
            }
          >
            {fx ? "人民币" : "美元"}
          </Button>
          <Button
            icon={paused ? Play : Pause}
            disabled={!source && !paused}
            onClick={toggle}
            variant={paused ? "active" : "ghost"}
            title="固定或恢复本页波形和记录，排班照常运行"
          >
            {paused ? "恢复更新" : "冻结列表"}
          </Button>
        </div>
        <div className="livePanel">
          {thread && (
            <div className="threadFilter">
              <span>当前会话</span>
              <button
                className="selectedTime"
                data-help={thread + " · 取消会话筛选"}
                onClick={() => {
                  setThread("");
                  chooseRange(null);
                }}
              >
                <b>{l.meta[thread]?.[0] || "未命名会话"}</b>
                <X />
              </button>
            </div>
          )}
          <div className="liveToolbar">
            {switcher}
            <div
              className={
                "pulseLabel " + (paused || unavailable || !source ? "off" : "")
              }
            >
              <i />
              {paused
                ? "已冻结 · " + time(paused.at, true)
                : unavailable
                  ? "等待更新"
                  : !source
                    ? "正在读取"
                    : latest
                      ? "最新记录 " +
                        (latest < since("today", at)
                          ? date(latest, true)
                          : time(latest, true))
                      : "等待记录"}
            </div>
            <button
              className="iconSub"
              aria-label={chart ? "收起图表" : "显示图表"}
              data-help={chart ? "收起图表" : "显示图表"}
              onClick={() => expand(!chart)}
            >
              <ChartColumn />
              {chart ? <ChevronUp /> : <ChevronDown />}
            </button>
          </div>
          {unavailable && <ErrorBox message={unavailable} />}
          {chart && view === "wave" && (
            <Pulse
              rows={matched}
              metric={metric}
              onMetric={chooseMetric}
              paused={snap}
              loading={!source && !unavailable}
              unavailable={!!unavailable}
              cc={cc}
              onRange={chooseRange}
              initialWindow={horizon}
              onWindow={(v) => {
                setHorizon(v);
                chooseRange(null);
              }}
              selection={bounds}
              partial={
                cc
                  ? !!(feed?.limited || feed?.skipped)
                  : !!(l.data?.skipped || l.data?.backfill || l.data?.more)
              }
            />
          )}
          <div className="scopeBar">
            <h3>
              {bounds ? "已选时段" : view === "wave" ? "记录范围" : "统计周期"}
            </h3>
            {bounds ? (
              <button
                className="selectedTime"
                onClick={() => chooseRange(null)}
                data-help="取消时段筛选"
              >
                {scopeLabel} <X />
              </button>
            ) : (
              <Tabs
                label="统计周期"
                value={span}
                list={Object.entries(spans)}
                onChange={(v) => {
                  period(v);
                  remember(0);
                  top();
                }}
              />
            )}
            <span className="fill" />
            <ShareTrigger
              rows={subset}
              stats={s.shares}
              title={
                bounds
                  ? "所选时段"
                  : thread || subset.length !== all.length
                    ? "筛选结果"
                    : spans[span]
              }
            />
            <button
              className="breakdownToggle"
              aria-expanded={split}
              onClick={() => details(!split)}
            >
              用量构成 {split ? <ChevronUp /> : <ChevronDown />}
            </button>
          </div>
          <div className="liveMetrics">
            {stat.map(([key, name, value, sub]) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === currentMetric && chart}
                data-metric={key}
                onClick={() => chooseMetric(key)}
                data-help={
                  "查看" + name + (view === "wave" ? "实时波形" : "分时统计")
                }
              >
                <small>{name}</small>
                <b key={value}>{source || paused ? value : "—"}</b>
                <span>{source || paused ? sub : "正在读取"}</span>
              </button>
            ))}
          </div>
          {split && (
            <div className="splitInfo">
              <span>
                输入 <b>{fmt(s.input)}</b>
              </span>
              <span>
                缓存读取 <b>{fmt(s.cached)}</b>
              </span>
              <span>
                缓存写入 <b>{fmt(s.write)}</b>
              </span>
              <span>
                输出 <b>{fmt(s.output)}</b>
              </span>
              {!cc && s.saved > 0 && (
                <span>缓存节省约 {amount(s.saved, fx)}（API 估值）</span>
              )}
            </div>
          )}
          {chart && view === "bars" && (
            <Distribution
              key={span}
              compact
              cc={cc}
              records={data}
              metric={metric}
              span={span}
              at={at}
              from={from}
              summary={chartSummary}
              selection={bounds}
              onSelect={chooseRange}
              toggleTokens={() => measure(metric === "net" ? "total" : "net")}
              rememberStep={remember}
              initialStep={step}
            />
          )}
          <div className="filters">
            <SearchBox
              value={filter}
              onChange={find}
              placeholder="搜索会话、模型、套餐或 ID"
            />
            <Select
              aria-label="筛选渠道"
              value={provider}
              onChange={setProvider}
              options={{
                ...options("provider", "全部渠道"),
                "@priced": "已折算的官方用量",
                "@pending": "官方 · 未折算",
                "@other": "其他或待核实",
              }}
            />
            <Select
              aria-label="筛选模型"
              value={model}
              onChange={setModel}
              options={options("model", "全部模型")}
            />
            {cc && (
              <Select
                aria-label="筛选状态"
                value={status}
                onChange={setStatus}
                options={{ ...options("code", "全部状态"), err: "所有错误" }}
              />
            )}
            {(model !== "*" ||
              provider !== "*" ||
              filter ||
              status !== "*") && (
              <button className="subtle" onClick={reset}>
                清除筛选 ×
              </button>
            )}
          </div>
          <div
            className="tableWrap feedWrap"
            ref={table}
            onScroll={(e) => {
              if (!paused && e.currentTarget.scrollTop > 56)
                freeze({
                  items,
                  at: Math.max(now(), at),
                  key: billingKey,
                  reason: "scroll",
                });
            }}
          >
            <table className={"dataTable feedTable" + (cc ? " withProxy" : "")}>
              <thead>
                <tr>
                  {[
                    "时间",
                    "会话",
                    "渠道与模型",
                    "订阅分摊",
                    cc ? "渠道估值" : "API 估值",
                    "额度占比",
                    "新增输入",
                    "输出",
                    "缓存命中",
                    ...(cc ? ["速度", "首字", "状态"] : ["用量类型"]),
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {subset.slice(0, limit).map((r, i) => {
                  const name = l.meta[r.id]?.[0] || "原会话";
                  function open() {
                    a.modal("用量明细", <Receipt r={r} fx={fx} />, {
                      wide: true,
                    });
                  }
                  return (
                    <tr
                      tabIndex={0}
                      key={r.key + ":" + i}
                      onClick={open}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") open();
                      }}
                      className={i === 0 ? "newest" : ""}
                    >
                      <td data-help={date(r.t, true)}>
                        {r.t < since("today", at)
                          ? date(r.t, true)
                          : time(r.t, true)}
                      </td>
                      <td data-clipped={name}>{name}</td>
                      <td
                        data-help={
                          r.provider + " · " + r.raw + " · " + r.bill.evidence
                        }
                      >
                        <span className={r.bill.official ? "officialFlag" : ""}>
                          {r.provider}
                        </span>
                        {r.bill.official && (
                          <small className="receiptPlan">
                            {plans[r.bill.plan]?.name || "套餐待核实"}
                          </small>
                        )}
                        <small className="cellSub">{r.model}</small>
                      </td>
                      <td
                        data-help={
                          r.bill.member == null
                            ? r.bill.evidence
                            : "订阅成本估算，按套餐月费分摊 · $" +
                              r.bill.member.toFixed(7)
                        }
                      >
                        {amount(r.bill.member, fx)}
                      </td>
                      <td
                        data-help={
                          r.cost == null ? "未计价" : "$" + r.cost.toFixed(7)
                        }
                      >
                        {amount(r.cost, fx)}
                      </td>
                      <td className="portionColumn">
                        <ShareCell bill={r.bill} />
                      </td>
                      <td>{fmt(r.input)}</td>
                      <td>{fmt(r.o)}</td>
                      <td>
                        <Hits i={r.i} c={r.c} />
                      </td>
                      {cc ? (
                        <>
                          <td>
                            {r.speed ? Math.round(r.speed) + " t/s" : "—"}
                          </td>
                          <td>{seconds(r.first)}</td>
                          <td>
                            <Badge
                              tone={
                                r.code >= 400
                                  ? "red"
                                  : r.code >= 200 && r.code < 300
                                    ? "green"
                                    : ""
                              }
                            >
                              {r.code ?? "—"}
                            </Badge>
                          </td>
                        </>
                      ) : (
                        <td>{r.single ? "单次" : "增量"}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!source && !paused && !unavailable ? (
              <Load msg="正在读取本机用量…" />
            ) : (
              !subset.length && (
                <Empty>
                  {unavailable
                    ? "等待恢复读取"
                    : cc
                      ? "没有符合条件的代理请求，可查看 Codex 独立统计"
                      : "当前范围暂无用量"}
                </Empty>
              )
            )}
            {limit < subset.length && (
              <Button onClick={() => more(limit + 100)}>显示更多</Button>
            )}
          </div>
          <div className="feedFooter">
            <small>
              {paused
                ? "已固定图表和列表，点「恢复更新」回到现在"
                : "每 1.5 秒检查本机增量 · 向下滚动自动冻结"}
              　·　{cc ? "代理估值" : "API 参考价"}仅供参考
            </small>
            <button className="jump" onClick={() => a.go("requests")}>
              HTTP 日志 <ArrowUpRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
