import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, useMemo, Component } from "react";
import {
  PanelsTopLeft,
  Rows3,
  CalendarDays,
  PieChart,
  LayoutDashboard,
  ChartBar,
  Minimize2,
  Maximize2,
  Pin,
  PinOff,
  MessagesSquare,
  Bot,
  History,
  ShieldCheck,
  ChartNoAxesCombined,
  Settings2,
  Cable,
  Plus,
  Search,
  X,
  Moon,
  Sun,
  ChevronsLeft,
  ChevronsRight,
  PanelLeft,
  ArrowDownToLine,
  Activity,
  CornerDownLeft,
  Clock3,
} from "lucide-react";
import {
  App,
  Button,
  Refresh,
  ErrorBox,
  Load,
  Dialog,
  TipLayer,
  rpc,
  desk,
  host,
  events,
  useApp,
  now,
  time,
  pending,
  actionNeeded,
  SearchBox,
  Entry,
  Empty,
} from "./core";
import { Board, Jobs, Settings } from "./board";
import { BridgePrompt, useBridgeStatus } from "./bridge";
import { Auto, Composer } from "./rules";
import { Usage } from "./usage";
import { Chat, Agents, Access } from "./comms";
import { useLiveSync } from "./sync";
import "./base.css";
import "./screens.css";

import { Home, Requests, Hours, Sessions, Models, Mini } from "./instrument";
import { useLedger, analysisPages } from "./ledger";
import { useSubscriptionFeed } from "./subscriptionFeed";
import { outlook } from "./outlook";
import "./kedu.css";
import "./subscriptionFeed.css";
import { Realtime } from "./realtime";
import "./realtime.css";
import "./dashboard.css";
import "./inspection.css";
import "./portion.css";
const routes = {
  activity: ["续跑中心", PanelsTopLeft, Board],
  auto: ["自动续跑", ShieldCheck, Auto],
  jobs: ["任务记录", History, Jobs],
  plan: ["新建排班", Plus, Composer],
  chat: ["会话", MessagesSquare, Chat],
  agents: ["子代理", Bot, Agents],
  access: ["外部接入", Cable, Access],
  usage: ["额度预测", ChartNoAxesCombined, Usage],
  home: ["用量总览", LayoutDashboard, Home],
  realtime: ["实时用量", Activity, Realtime],
  sessions: ["会话用量", ChartBar, Sessions],
  requests: ["请求日志", Rows3, Requests],
  hours: ["时段分析", CalendarDays, Hours],
  models: ["模型与渠道", PieChart, Models],
  settings: ["设置", Settings2, Settings],
  mini: ["ChatContinue", Activity, Mini],
};
const isPlan = (p) =>
  [...analysisPages, "activity", "auto", "plan", "jobs", "usage"].includes(p);
const isRoster = (p) => ["auto", "plan"].includes(p);
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Empty
        action={
          <button onClick={() => this.setState({ failed: false })}>
            重新打开
          </button>
        }
      >
        这个视图读取失败，请刷新后重试。
      </Empty>
    ) : (
      this.props.children
    );
  }
}
function Quick() {
  const a = useApp(),
    [v, set] = useState(""),
    [res, list] = useState([]),
    [loading, load] = useState(false);
  useEffect(() => {
    let valid = true;
    load(true);
    const t = setTimeout(
      () =>
        desk("list", { query: v.trim() })
          .then((d) => {
            if (valid) list(d.items);
          })
          .catch((e) => {
            if (valid) a.alert(e.message);
          })
          .finally(() => {
            if (valid) load(false);
          }),
      220,
    );
    return () => {
      valid = false;
      clearTimeout(t);
    };
  }, [v]);
  function choose(t) {
    a.close();
    a.go("chat", { target: t });
  }
  return (
    <>
      <SearchBox
        focus
        value={v}
        onChange={set}
        onSearch={() => !loading && res[0] && choose(res[0])}
        placeholder="输入会话标题、ID 或链接"
      />
      <div className="quick">
        {loading ? (
          <Load />
        ) : (
          res.map((t) => (
            <Entry
              key={t.id}
              title={t.name}
              sub={t.id}
              icon={MessagesSquare}
              onClick={() => choose(t)}
            />
          ))
        )}
        {!loading && !res.length && <Empty>没有匹配的会话</Empty>}
      </div>
    </>
  );
}
function Root() {
  const [route, setRoute] = useState({ page: "activity", key: 0 }),
    page = route.page,
    ref = useRef(route);
  const [hidden, hide] = useState(true),
    [live, put] = useState(null),
    liveRef = useRef(null),
    [overview, setOverview] = useState(null);
  const [busy, loading] = useState(false),
    [refreshKey, bump] = useState(0),
    [err, alert] = useState(""),
    [offline, fail] = useState("");
  const [lock, setLock] = useState(false),
    locked = useRef(false),
    [dialog, setDialog] = useState(null),
    dlg = useRef(null);
  const [notice, say] = useState(""),
    toastId = useRef(),
    [compact, collapse] = useState(localStorage.rail === "small");
  const [dark, theme] = useState(localStorage.keduTheme !== "light"),
    [reduce, motion] = useState(localStorage.motion === "off");
  const [period, interval] = useState(Number(localStorage.period) || 15),
    [stale, setStale] = useState(false);
  const [draft, edit] = useState(null),
    [composer, compose] = useState(null),
    buffers = useRef(new Map()),
    positions = useRef({});
  const counter = useRef(0),
    statusSeq = useRef(0),
    mounted = useRef(false),
    hiddenRef = useRef(true);
  const actions = useRef({});
  const bridge = useBridgeStatus(page, hidden);
  const ledger = useLedger(page, live?.scope, hidden, refreshKey, live?.quota);
  const feed = useSubscriptionFeed(ledger);
  // Keep this separate from live usage, which also feeds the rules UI.
  const forecast = useMemo(
    () =>
      outlook(
        live?.quota,
        live?.usage,
        !ledger.error && ledger.data?.scope === live?.scope
          ? ledger.data
          : null,
      ),
    [live?.quota, live?.usage, live?.scope, ledger.data, ledger.error],
  );
  const mini = page === "mini",
    prior = useRef("activity"),
    [pinned, pin] = useState(false);
  const [sync, engine] = useLiveSync({
    page,
    hidden,
    period,
    scope: live?.scope,
    blocked: !!((dialog && !dialog.live) || lock || busy),
    liveRef,
    actions,
  });
  const lastGood = useRef(null);
  const generation = useRef(0);
  function toast(m) {
    say(m);
    clearTimeout(toastId.current);
    toastId.current = setTimeout(() => say(""), 3200);
  }
  function dismiss() {
    dlg.current = null;
    setDialog(null);
    alert("");
  }
  function close() {
    if (!locked.current) dismiss();
  }
  function modal(title, body, options = {}) {
    if (dlg.current || locked.current) return;
    const spec = { title, body, ...options, key: crypto.randomUUID() };
    alert("");
    dlg.current = spec;
    setDialog(spec);
  }
  function confirm(title, body, ok, run, danger) {
    modal(title, body, { run, ok, danger });
  }
  async function after(f) {
    try {
      if (typeof f === "function") await f();
    } catch (e) {
      alert(e.message);
    }
  }
  async function write(fn) {
    if (locked.current) throw Error("上一项操作尚未结束");
    generation.current++;
    locked.current = true;
    setLock(true);
    alert("");
    try {
      return await fn();
    } finally {
      locked.current = false;
      setLock(false);
    }
  }
  const plan = (op, data = {}) =>
    rpc("plan", op, { ...data, scope: liveRef.current?.scope });
  function update(data) {
    liveRef.current = data;
    put(data);
  }
  function patch(changes) {
    if (liveRef.current) update({ ...liveRef.current, ...changes });
  }
  function reset() {
    dismiss();
    edit(null);
    compose(null);
    buffers.current.clear();
    positions.current = {};
    lastGood.current = null;
    setStale(false);
    update(null);
    counter.current++;
    loading(false);
  }
  async function status() {
    const n = ++statusSeq.current;
    try {
      const r = await desk("overview");
      if (n === statusSeq.current) setOverview(r);
    } catch (e) {
      if (n === statusSeq.current) setOverview(null);
      if (ref.current.page === "settings") throw e;
    }
  }
  async function readMeter() {
    const scope = liveRef.current?.scope;
    if (!scope) return;
    try {
      const result = await plan("readMeter");
      if (scope !== liveRef.current?.scope) return;
      if (result.changedAccount) {
        setStale(true);
        engine.current.local.wake();
        return false;
      }
      const { quota, usage, sampling } = result;
      if (quota.unavailable && quota.unavailable !== "api") {
        const old = lastGood.current;
        patch({
          sampling,
          quota: old?.quota || quota,
          usage: old?.usage || {},
          quotaError: quota.reason || sampling?.error || "额度读取失败",
        });
        setStale(true);
        return false;
      }
      lastGood.current = { quota, usage };
      patch({ quota, usage, sampling, quotaError: null });
      setStale(false);
      return true;
    } catch (e) {
      if (scope !== liveRef.current?.scope) return;
      patch({ quotaError: e.message });
      setStale(true);
      return false;
    }
  }
  async function fetchPage(p = ref.current.page, opts = {}) {
    const silent = !!opts.silent;
    if (
      silent &&
      (locked.current ||
        (dlg.current && !dlg.current.live) ||
        hiddenRef.current)
    )
      return;
    const n = ++counter.current,
      epoch = generation.current,
      prev = liveRef.current;
    if (!silent) {
      loading(true);
      alert("");
      fail("");
    }
    if (!opts.append && !opts.queryOnly && isPlan(p)) status().catch(() => {});
    try {
      if (!isPlan(p)) {
        if (opts.manual !== false) bump((x) => x + 1);
        await status();
        return true;
      }
      const roster = isRoster(p),
        same = prev?.forPage === p;
      const query = opts.query ?? (roster && same ? prev.query : "") ?? "";
      const pages =
        roster && same && query === prev.query && !opts.queryOnly
          ? prev.pages || 1
          : 1;
      const r = await plan("sync", {
        roster,
        query,
        cursor: opts.append ? prev?.cursor : null,
        pages: opts.append ? 1 : pages,
        force: !silent,
      });
      if (
        n !== counter.current ||
        (silent &&
          (epoch !== generation.current ||
            (dlg.current && !dlg.current.live) ||
            locked.current))
      )
        return;
      if (prev && prev.scope !== r.scope) {
        reset();
        toast("账号已切换，已清除原账号的选择和草稿");
        const next = { page: p, key: ref.current.key + 1 };
        ref.current = next;
        setRoute(next);
        engine.current.local.wake(150);
        return;
      }
      const current = liveRef.current;
      const items = roster
        ? [
            ...new Map(
              [
                ...(opts.append && current ? current.items : []),
                ...r.items,
              ].map((t) => [t.id, t]),
            ).values(),
          ]
        : current?.items || [];
      update({
        ...current,
        ...r,
        items,
        query: roster ? query : current?.query,
        forPage: roster ? p : current?.forPage,
        pages: roster ? (opts.append ? pages + 1 : pages) : current?.pages,
        at: now(),
      });
      fail("");
      if (r.missed && !silent) toast(r.missed + " 个会话暂时无法核对");
      if (!opts.queryOnly && opts.manual !== false) {
        bump((x) => x + 1);
        engine.current.meter.wake();
      }
      return true;
    } catch (e) {
      if (n === counter.current) fail(e.message);
      return false;
    } finally {
      if (!silent && n === counter.current) loading(false);
    }
  }
  function invalidate() {
    engine.current.local.wake(200);
  }
  function go(p, data = {}) {
    if (!routes[p] || locked.current || dlg.current) return;
    if (p === "plan" && data.target && !data.only && composer) {
      confirm(
        "替换排班草稿的收件人？",
        <p>
          将改为只向选中的会话安排普通消息，不会立即发送。保留原草稿文字与时间，请重新核对。
        </p>,
        "替换",
        () => () =>
          go(p, {
            ...data,
            confirmed: true,
            replaceTargets: false,
            only: true,
          }),
      );
      return;
    }
    if (p === "mini" && ref.current.page !== "mini") {
      prior.current = ref.current.page;
      host.postMessage("mini");
    }
    if (p !== "mini" && ref.current.page === "mini") {
      pin(false);
      host.postMessage("full");
    }
    const r = { page: p, key: ref.current.key + 1, ...data };
    ref.current = r;
    setRoute(r);
    alert("");
    fail("");
    hiddenRef.current = false;
    hide(false);
    if (p === "plan" && data.target)
      compose((old) => ({
        ...old,
        mode: "message",
        targets: {
          ...(data.replaceTargets || data.only ? {} : old?.targets),
          [data.target.id]: data.target,
        },
      }));
    fetchPage(p, {
      query: data.query ?? (isRoster(p) ? "" : undefined),
      manual: false,
    });
  }
  const quick = () =>
    !locked.current && modal("查找会话", <Quick />, { custom: true });
  const quit = () =>
    confirm(
      "退出工作台？",
      <p>
        窗口和托盘将关闭，未保存的草稿会丢失。后台仍会处理已启用的排班。若要阻止投递，请先暂停本机排班。
      </p>,
      "退出工作台",
      () => {
        host.postMessage("exit");
      },
      true,
    );
  function navigate(key, guide = false) {
    if (key === "hide") {
      hiddenRef.current = true;
      hide(true);
      return;
    }
    if (key === "visible" && !hiddenRef.current) return;
    const wasHidden = hiddenRef.current;
    hiddenRef.current = false;
    hide(false);
    if (locked.current || dlg.current) return;
    if (key === "quit") return quit();
    if (key === "visible" || key === "restore") {
      if (wasHidden) fetchPage();
      return;
    }
    go(key, key === "auto" && guide ? { guide: true } : {});
  }
  actions.current = {
    navigate,
    invalidate,
    go,
    quick,
    quit,
    status,
    refresh: fetchPage,
    readMeter,
    sampleFailure: (detail) => {
      if (!liveRef.current || hiddenRef.current) return;
      patch({ sampling: { ...liveRef.current.sampling, ...detail.sampling } });
      setStale(true);
    },
  };
  useEffect(() => {
    function listen(e) {
      if (e.detail.navigation) actions.current.navigate(e.detail.navigation, e.detail.guide === true);
    }
    function keys(e) {
      if (locked.current || dlg.current || e.isComposing) return;
      if (e.ctrlKey && ["k", "n", "r"].includes(e.key)) {
        e.preventDefault();
        if (e.key === "k") actions.current.quick();
        else actions.current.go(e.key === "n" ? "plan" : ref.current.page);
      }
    }
    events.addEventListener("host", listen);
    window.addEventListener("keydown", keys);
    if (!mounted.current) {
      mounted.current = true;
      host.postMessage("ready");
    }
    return () => {
      events.removeEventListener("host", listen);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    localStorage.keduTheme = localStorage.theme = dark ? "dark" : "light";
    host.postMessage(localStorage.theme);
    document.documentElement.dataset.theme = localStorage.theme;
  }, [dark]);
  useEffect(() => {
    localStorage.motion = reduce ? "off" : "on";
    document.documentElement.classList.toggle("reduce", reduce);
  }, [reduce]);
  const q = overview?.queue;
  const ctx = {
    bridge,
    feed,
    ledger,
    forecast,
    page,
    route,
    go,
    hidden,
    live,
    overview,
    plan,
    fetchPage,
    refreshKey,
    status,
    patch,
    busy,
    err,
    alert,
    toast,
    lock,
    write,
    close,
    dismiss,
    modal,
    confirm,
    quit,
    after,
    dialog,
    draft,
    edit,
    composer,
    compose,
    buffers: buffers.current,
    pos: positions.current,
    period,
    sync,
    setPeriod: (p) => {
      localStorage.period = p;
      interval(p);
    },
    stale,
    reduce,
    motion,
    dark,
    theme,
    invalidate,
  };
  const [name, , Page] = routes[page];
  const mode = q?.held
    ? "已暂停"
    : q?.worker
      ? "后台运行中"
      : !q
        ? "状态未知"
        : q.watch || q.due
          ? "后台未运行"
          : "无待办";
  const ready =
    !isPlan(page) ||
    (live &&
      (page === "jobs" ||
        (live.rules && (!isRoster(page) || live.forPage === page))));
  const stamp = isPlan(page) ? live?.at : overview?.now;
  return (
    <App.Provider value={ctx}>
      <div
        className={
          "app " + (mini ? "miniMode " : "") + (compact ? "compact" : "")
        }
      >
        <aside>
          <button
            className="brand"
            aria-label="ChatContinue · 续跑中心"
            data-help={compact ? "续跑中心" : undefined}
            onClick={() => go("activity")}
          >
            <img src="mark.svg" alt="" />
            <span className="wordmark">Chat<span>Continue</span></span>
          </button>
          <div className="railTop">
            <Button
              title="搜索会话 (Ctrl+K)"
              icon={Search}
              variant="quickSearch"
              onClick={quick}
            >
              <span>搜索会话</span>
              <kbd>Ctrl K</kbd>
            </Button>
          </div>
          <nav>
            {Object.entries(routes).map(([p, [title, I]]) => {
              if (p === "mini") return null;
              const count =
                p === "jobs" ? live?.jobs.filter(pending).length : null;
              return (
                <div key={p} className={"navrow nr-" + p}>
                  {["chat", "usage", "settings"].includes(p) && (
                    <div className="navline" />
                  )}
                  <button
                    data-help={compact ? title : undefined}
                    aria-label={title}
                    id={"to-" + p}
                    aria-current={page === p ? "page" : undefined}
                    disabled={lock}
                    onClick={() => go(p)}
                  >
                    <I />
                    <span>{title}</span>
                    {!!count && <em>{count}</em>}
                    {((p === "auto" && draft) ||
                      (p === "plan" && composer)) && <i className="dirty" />}
                  </button>
                </div>
              );
            })}
          </nav>
          <div className="railEnd">
            <button
              className="engine"
              onClick={() => go("settings")}
              data-help={mode + " · 查看进程与服务"}
            >
              <i
                className={
                  "led " +
                  (q?.worker && !q.held
                    ? "ok"
                    : q?.held || q?.watch
                      ? "warn"
                      : "")
                }
              />
              <span>{mode}</span>
              <Activity />
            </button>
            <div className="row">
              <Button
                title={dark ? "浅色模式" : "深色模式"}
                variant="ghost"
                icon={dark ? Sun : Moon}
                onClick={() => theme(!dark)}
              />
              <span className="grow" />
              <Button
                className="fold"
                variant="ghost"
                title={compact ? "展开导航" : "收起导航"}
                icon={compact ? ChevronsRight : ChevronsLeft}
                onClick={() => {
                  localStorage.rail = compact ? "normal" : "small";
                  collapse(!compact);
                }}
              />
            </div>
          </div>
        </aside>
        <main>
          <header>
            {mini && <img width="23" src="mark.svg" />}
            <h1>{name}</h1>
            {page === "auto" && draft && <BadgeDraft />}
            <span className="grow" />
            {isPlan(page) ? (
              <SyncStatus />
            ) : busy ? (
              <small>正在更新…</small>
            ) : stamp ? (
              <small>更新于 {time(stamp, true)}</small>
            ) : null}
            {mini && (
              <Button
                title={pinned ? "取消置顶" : "置顶面板"}
                variant={pinned ? "active" : "ghost"}
                icon={pinned ? PinOff : Pin}
                onClick={() => {
                  host.postMessage(pinned ? "unpin" : "pin");
                  pin(!pinned);
                }}
              />
            )}
            <Button
              title={mini ? "返回工作台" : "迷你面板"}
              icon={mini ? Maximize2 : Minimize2}
              variant="ghost"
              onClick={() => go(mini ? prior.current : "mini")}
            />
            <Refresh busy={busy} onClick={() => { if (["settings", "activity", "agents"].includes(page)) bridge.refresh(); return fetchPage(); }} />
            <Button
              title="收进系统托盘"
              icon={ArrowDownToLine}
              variant="ghost"
              onClick={() => host.postMessage("hide")}
            />
          </header>
          {busy && <div className="progress" />}
          {!dialog && (
            <ErrorBox
              message={err || offline}
              retry={offline ? () => fetchPage() : () => alert("")}
            />
          )}
          <div className="workspace" inert={!!(lock && !dialog)}>
            <Boundary key={route.key}>
              {ready ? (
                <Page key={route.key} />
              ) : busy ? (
                <Load
                  msg={
                    isRoster(page)
                      ? "正在核对会话与最近轮次…"
                      : "正在读取当前账号…"
                  }
                />
              ) : (
                <Empty
                  action={<div className="stack"><Button onClick={() => fetchPage()}>重新读取</Button><BridgePrompt /></div>}
                >
                  暂时无法核对当前账号
                </Empty>
              )}
            </Boundary>
          </div>
        </main>
      </div>
      {dialog && <Dialog key={dialog.key} spec={dialog} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <TipLayer />
    </App.Provider>
  );
}
function SyncStatus() {
  const a = useApp(),
    s = a.sync,
    q = a.live?.quota;
  const offline = s.localErrors > 0,
    meter = a.page !== "jobs" && q?.unavailable !== "api";
  const issue = offline || (meter && a.stale);
  const working = a.busy || s.localBusy || (meter && s.meterBusy);
  const label = offline
    ? "正在重连"
    : issue
      ? "额度待更新"
      : a.busy
        ? "正在同步"
        : meter && q?.unavailable === "loading"
          ? "正在读取额度"
          : "自动同步";
  return (
    <button
      className={
        "syncStatus " + (issue ? "warn " : "") + (working ? "syncing" : "")
      }
      onClick={() => a.modal("同步详情", <SyncDetails />, { live: true })}
      data-help="查看各项数据上次同步和下次核验时间"
    >
      <i />
      <span>{label}</span>
      <time>{time(a.live?.at, true)}</time>
    </button>
  );
}
function SyncDetails() {
  const a = useApp(),
    s = a.sync,
    l = a.live,
    q = l?.quota;
  const fields = [
    [
      "任务与规则",
      time(l?.at, true),
      s.localBusy ? "正在同步" : "下次 " + time(s.localDue, true),
    ],
    ...(analysisPages.includes(a.page)
      ? [
          [
            "本机日志",
            time(a.ledger.data?.at, true),
            a.ledger.busy
              ? "正在汇总"
              : a.ledger.fast
                ? "每 1.5 秒检查本机增量 · 每 15 秒核对会话"
                : "面板可见时每 15 秒更新",
          ],
        ]
      : []),
    ...(a.page === "jobs"
      ? []
      : [
          [
            "订阅额度",
            time(l?.sampling?.last, true),
            q?.unavailable === "api"
              ? "API 渠道"
              : s.meterBusy
                ? "正在读取"
                : "下次 " + time(s.meterDue, true),
          ],
        ]),
    [
      "后台监听",
      l?.rules?.held ? "已暂停" : l?.rules?.enabled ? l.rules.status : "关闭",
      l?.rules?.enabled && !l.rules.held && l.rules.nextSweep
        ? "定时复核 " + time(l.rules.nextSweep, true)
        : "",
    ],
  ];
  return (
    <div className="stack">
      {fields.map(([name, last, next]) => (
        <div className="row spread wrap" key={name}>
          <strong>{name}</strong>
          <span>{last}</span>
          <small>{next}</small>
        </div>
      ))}
      {a.stale && (
        <div className="notice amber">
          {l?.quotaError || "暂时没有新额度读数"}
          。保留上次读数，恢复连接后自动更新。
        </div>
      )}
      <small>
        任务变化会立即通知本页。排班后台会自行核验额度，收进托盘或关闭工作台后仍按已保存的规则运行。
      </small>
    </div>
  );
}
function BadgeDraft() {
  return <span className="draftLabel">未保存</span>;
}
createRoot(document.getElementById("root")).render(<Root />);
