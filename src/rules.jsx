import { useState, useRef, useEffect } from "react";
import {
  ShieldCheck,
  ShieldOff,
  Clock3,
  ChevronRight,
  SlidersHorizontal,
  CalendarClock,
  MessagesSquare,
  ArrowRight,
  Globe2,
  Check,
  Plus,
  Search,
  Undo2,
  ArrowLeft,
  Radio,
  Settings2,
  FileClock,
  TriangleAlert,
  X,
  CircleCheck,
  Timer,
  Wifi,
  ArrowUpRight,
  Save,
  Pause,
} from "lucide-react";
import {
  Button,
  Entry,
  Split,
  Back,
  SearchBox,
  Target,
  Field,
  Select,
  KV,
  Badge,
  Tabs,
  Original,
  Hint,
  Empty,
  Load,
  ErrorBox,
  Switch,
  useApp,
  desk,
  states,
  tone,
  kind,
  fmt,
  pct,
  now,
  time,
  date,
  when,
  pending,
  checking,
  actionNeeded,
  channels,
  third,
  duration,
  model,
} from "./core";
import { Diagnostic, JobActions, JobBadge, Control, queueState } from "./board";
import { MeterStrip, windows, windowName } from "./usage";

const modes = {
  message: "发送消息",
  guard: "只续跑限额中断",
  notify: "只提醒我",
};
const opts = { inherit: "跟随全局", on: "开启", off: "关闭" };
const bool = (v) => (v === "inherit" ? null : v === "on");
const opt = (v) => (v == null ? "inherit" : v ? "on" : "off");
const canSelect = (x, m) => x.direct && (m === "message" || x.eligible);
const normalize = (s) =>
  (s || "")
    .trim()
    .toLowerCase()
    .replace(/^codex:\/\/threads\//, "")
    .replace(/\/$/, "");
function getRules(p, t) {
  const o = p.overrides[t.id] || {},
    f = t.protection?.floors || {};
  return {
    quota: o.quota ?? p.quota,
    network: o.network ?? p.network,
    text: o.text || p.text,
    minShort: Math.max(f.short || 0, o.minShort ?? p.minShort),
    minWeek: Math.max(f.week || 0, o.minWeek ?? p.minWeek),
  };
}
function classify(t, p, jobs) {
  const o = p.overrides[t.id],
    grant = p.adoptions?.[t.id];
  const j = jobs.find(
    (j) =>
      j.target.id === t.id && j.mode === "auto" && j.target.turn === t.turn,
  );
  if (j)
    return j.outcome?.code === "newer_turn"
      ? ["已有新轮次", "blue", j]
      : j.state === "queued" && !j.checkAt
        ? ["待唤醒", "amber", j]
        : [states[j.state], tone(j.state), j];
  const received = jobs.find(
    (x) =>
      x.target.id === t.id &&
      x.turnId &&
      x.turnId === t.turn &&
      x.mode === "auto",
  );
  if (received && received.state === "seen" && !t.ended)
    return [received.activityAt ? "已核实执行" : "已启动", "blue", received];
  if (grant?.eligible && grant.turn === t.turn) return ["可接管", "blue"];
  if (t.errorClass) return [t.state || "核对中断", "amber"];
  if (!t.autoConfig && !o) return ["仅查看", ""];
  const r = getRules(p, t);
  return o
    ? [!r.quota && !r.network ? "单独关闭" : "单独规则", "blue"]
    : ["跟随全局", ""];
}
function Picker({
  auto = false,
  selected = {},
  choose,
  current,
  policy,
  global,
  mode = "message",
}) {
  const a = useApp(),
    d = a.live;
  const [query, set] = useState(d.query || ""),
    [filter, select] = useState("all");
  const ref = useRef(),
    s = normalize(query);
  const sources = { ...Object.fromEntries(d.items.map((t) => [t.id, t])) };
  const overrides = policy?.overrides || {};
  const matches = (t) =>
    !s ||
    [t.name, t.id, channels(t), model(t), t.state]
      .join(" ")
      .toLowerCase()
      .includes(s);
  const filterIds = Object.keys(overrides);
  const list =
    filter === "chosen"
      ? Object.values(selected)
      : filter === "custom"
        ? filterIds.map(
            (id) =>
              sources[id] || { id, name: overrides[id].name, missing: true },
          )
        : d.items;
  const rows = list.filter(
    (t) =>
      matches(t) &&
      (filter !== "failed" || t.errorClass || t.cause) &&
      (filter !== "ok" || t.autoConfig),
  );
  const filters = auto
    ? [
        ["all", "全部"],
        [
          "failed",
          "已中断",
          d.items.filter((t) => t.errorClass || t.cause).length,
        ],
        ["custom", "单独设置", filterIds.length],
        ["ok", "可设置"],
      ]
    : [
        ["all", "全部"],
        ["chosen", "已选择", Object.keys(selected).length],
      ];
  const search = () => {
    if (a.busy) return;
    select("all");
    return a.fetchPage(a.page, { query: query.trim(), queryOnly: true });
  };
  useEffect(() => {
    ref.current.scrollTop = 0;
  }, [filter, query]);
  useEffect(() => {
    if (current?.id)
      ref.current.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }, [current?.id]);
  return (
    <>
      {auto && (
        <button
          className={"globalEntry " + (!current ? "on" : "")}
          onClick={global}
        >
          <span className="itemIcon blue">
            <SlidersHorizontal />
          </span>
          <strong>全局规则</strong>
          <span className="grow" />
          <Badge tone={d.rules.enabled && !d.rules.held ? "green" : ""} dot>
            {d.rules.enabled ? (d.rules.held ? "已暂停" : "开启") : "关闭"}
          </Badge>
          <ChevronRight />
        </button>
      )}
      <div className="masterTop">
        <div className="row spread">
          <h3>{auto ? "按会话设置" : "选择已有会话"}</h3>
          <small>{d.items.length} 个已加载</small>
        </div>
        <SearchBox
          value={query}
          onChange={(v) => {
            set(v);
            if (!v && d.query && !a.busy)
              a.fetchPage(a.page, { query: "", queryOnly: true });
          }}
          onSearch={search}
          placeholder="搜索标题、ID 或会话链接"
        />
        <Tabs
          list={filters}
          value={filter}
          onChange={(k) => {
            select(k);
            if (k === "chosen" || k === "custom") set("");
          }}
          label="会话筛选"
        />
      </div>
      <div className="list" ref={ref}>
        {rows.map((t) => {
          const on = !!selected[t.id],
            disabled = !auto && !on && !canSelect(t, mode);
          const [label, color] = auto ? classify(t, policy, d.jobs) : [];
          const meta = t.missing
            ? "未在本页加载 · 可修改已有规则"
            : [channels(t), model(t), t.state !== label ? t.state : null]
                .filter(Boolean)
                .join(" · ");
          return (
            <Entry
              key={t.id}
              title={t.name}
              sub={meta}
              tooltip={[
                t.name,
                t.id,
                meta,
                disabled
                  ? mode === "message"
                    ? "该会话不接受直接输入"
                    : "仅限已确认或待核实的官方额度中断"
                  : t.errorReason,
              ]
                .filter(Boolean)
                .join("\n")}
              disabled={disabled}
              active={auto ? t.id === current?.id : on}
              checked={auto ? null : on}
              tag={auto ? <Badge tone={color}>{label}</Badge> : null}
              onClick={() => choose(t)}
            />
          );
        })}
        {!rows.length && (
          <Empty>
            {filter === "custom"
              ? "没有单独设置的会话"
              : filter === "chosen"
                ? "还未选择会话"
                : "当前列表中没有匹配项"}
          </Empty>
        )}
        {filter !== "chosen" && filter !== "custom" && (
          <div className="more">
            {normalize(d.query) !== s ? (
              <Button icon={Search} disabled={a.busy} onClick={search}>
                {s ? "在所有会话中搜索" : "返回最近会话"}
              </Button>
            ) : d.cursor ? (
              <Button
                disabled={a.busy}
                onClick={() =>
                  a.fetchPage(a.page, {
                    append: true,
                    query: d.query,
                    queryOnly: true,
                  })
                }
              >
                加载更多
              </Button>
            ) : null}
          </div>
        )}
      </div>
      {s && normalize(d.query) !== s && (
        <div className="masterFoot">
          <Button
            variant="link"
            icon={Search}
            disabled={a.busy}
            onClick={search}
          >
            在所有会话中搜索 ↵
          </Button>
        </div>
      )}
    </>
  );
}
function Limits({ p, patch, optional = false, t }) {
  const a = useApp(),
    q = a.live.quota,
    ext = t && third(t);
  return (
    <div className="stack tight">
      <h3>
        官方额度门槛{" "}
        <Hint text="按账号实际返回的周期核验。设为 5% 时，剩余正好 5% 仍需等待。读取失败时自动重试，旧读数只供查看。" />
      </h3>
      <div
        className={
          "two thresholds " + (windows(q).length === 1 ? "single" : "")
        }
      >
        {[
          ["minShort", "short", "5 小时"],
          ["minWeek", "week", "每周"],
        ]
          .filter(([, key]) => windows(q).includes(key))
          .map(([k, key, name]) => {
            const n = q[key].left,
              valid =
                !a.stale &&
                !q.unavailable &&
                Number.isFinite(n) &&
                q[key].reset > now();
            const floor = Math.max(
              t?.protection?.floors?.[key] || 0,
              Number(
                p[k] !== "" && p[k] != null
                  ? p[k]
                  : (a.draft || a.live.rules)[k],
              ),
            );
            return (
              <div className="threshold" key={k}>
                <label>
                  {name}高于
                  <span className="number">
                    <input
                      aria-label={name + "门槛"}
                      type="text"
                      inputMode="numeric"
                      placeholder={optional ? "全局" : "0"}
                      maxLength={2}
                      value={p[k] ?? ""}
                      onChange={(e) => {
                        if (/^\d{0,2}$/.test(e.target.value))
                          patch({ [k]: e.target.value });
                      }}
                    />
                    %
                  </span>
                </label>
                <small
                  className={valid && n <= floor && !ext ? "warnText" : ""}
                >
                  {!valid ? "余量待核验" : "当前 " + pct(n)}
                  {ext
                    ? " · 本线路不使用"
                    : valid
                      ? n <= floor
                        ? " · 未超过 " + floor + "%"
                        : " · 已超过 " + floor + "%"
                      : ""}
                </small>
              </div>
            );
          })}
      </div>
      <small>
        {ext
          ? "该会话最近使用第三方渠道，按渠道返回的时间核验。"
          : a.stale || q.unavailable
            ? q.unavailable === "loading" && !a.stale
              ? "正在核对账号适用的额度周期…"
              : "等待读取有效额度，旧读数不会触发续跑。"
            : q.blocked || q.allowed === false
              ? "服务端仍在限制使用，后台会再次核验。"
              : windows(q).length === 1
                ? "当前账号仅核验" +
                  (windows(q)[0] === "week" ? "周额度" : "5 小时额度") +
                  "，其他门槛已保留。"
                : "两项都须超过门槛。CC Switch 官方保护线更高时，以较高值为准。"}
      </small>
    </div>
  );
}
function Spacing({ p, patch, global }) {
  const base = useApp(),
    span = p.spread;
  const inherited = !global && span == null;
  const enabled = !!span?.length;
  function toggle(v) {
    patch({ spread: v ? [30, 180] : [] });
  }
  const policy = base.draft || base.live.rules;
  const label = policy.spread?.length
    ? policy.spread.join("–") + " 秒"
    : "关闭";
  return (
    <div className="stack tight">
      {global ? (
        <Switch
          title="随机等待后续跑"
          value={enabled}
          onChange={toggle}
          hint="首次核验通过后再等一段时间，错开多个会话的请求。"
        />
      ) : (
        <div className="row spread">
          <strong>随机等待</strong>
          <Select
            aria-label="会话随机等待"
            value={inherited ? "inherit" : enabled ? "on" : "off"}
            options={{
              inherit: "跟随全局 · " + label,
              on: "开启",
              off: "关闭",
            }}
            onChange={(v) =>
              v === "inherit" ? patch({ spread: null }) : toggle(v === "on")
            }
          />
        </div>
      )}
      {enabled && (
        <>
          <div className="two">
            {["最短等待（秒）", "最长等待（秒）"].map((text, i) => (
              <Field label={text} key={text}>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={span[i]}
                  onChange={(e) => {
                    if (/^\d{0,4}$/.test(e.target.value)) {
                      const v = span.slice();
                      v[i] = e.target.value;
                      patch({ spread: v });
                    }
                  }}
                />
              </Field>
            ))}
          </div>
          <small>
            1–1800
            秒。每条安排只抽一次，时间到后重新核验。只影响新建的自动续跑，不改已有安排和手动排班。
          </small>
        </>
      )}
    </div>
  );
}
function SettingsForm({ t, p, patch }) {
  const a = useApp(),
    global = !t,
    base = a.draft || a.live.rules;
  const trigger = (key, name, hint) =>
    global ? (
      <Switch
        value={p[key]}
        onChange={(v) => patch({ [key]: v })}
        title={name}
        hint={hint}
      />
    ) : (
      <div className="row spread">
        <strong>{name}</strong>
        <Select
          aria-label={name}
          value={opt(p[key])}
          options={{
            ...opts,
            inherit: "跟随全局 · " + (base[key] ? "开" : "关"),
          }}
          onChange={(v) => patch({ [key]: bool(v) })}
        />
      </div>
    );
  return (
    <div className="stack">
      <section className="stack tight">
        {global && (
          <>
            <Switch
              title="自动续跑"
              value={p.enabled}
              onChange={(v) => patch({ enabled: v })}
              hint="总开关。新旧普通主会话都适用，单独规则优先。"
            />
            <div className="divide" />
          </>
        )}
        {trigger(
          "quota",
          "额度恢复后继续",
          "官方线路看剩余百分比，第三方按渠道返回的时间等待。",
        )}
        {trigger(
          "network",
          "网络中断后继续",
          "确认失败后至少等待 90 秒，给客户端留出重连时间。",
        )}
      </section>
      <Limits p={p} patch={patch} optional={!global} t={t} />
      <Spacing p={p} patch={patch} global={global} />
      <Field
        label={global ? "唤醒消息" : "专属唤醒消息"}
        hint={
          global
            ? "向原会话发送一条新消息，不是重试原请求。"
            : "留空跟随全局。当前全局消息：" + base.text.slice(0, 80)
        }
      >
        <textarea
          aria-label="唤醒消息"
          maxLength={8000}
          rows={2}
          value={p.text || ""}
          onChange={(e) => patch({ text: e.target.value })}
          placeholder={global ? "继续" : "使用全局消息"}
        />
      </Field>
      {global ? (
        <Field
          label="入队后如何唤醒"
          hint={
            p.noLaunchChecks
              ? "旧版排班后台仍在运行。请先切换到 6.1 后台，才能自动核对启动。"
              : p.openAfter
                ? "每次提交后都将 Codex 切到前台。"
                : p.wakeStalled
                  ? "只在原消息仍单独排队、原轮次未变时打开一次。会切到前台，不会重发。"
                  : "已卸载的会话可能需要手动打开。后台仍会核对是否启动。"
          }
        >
          <select
            aria-label="入队后如何唤醒"
            value={p.openAfter ? "now" : p.wakeStalled ? "stalled" : "never"}
            onChange={(e) =>
              patch({
                openAfter: e.target.value === "now",
                wakeStalled: e.target.value === "stalled",
              })
            }
          >
            <option value="stalled">排队 20 秒仍未启动时打开</option>
            <option value="now">提交后立即打开原会话</option>
            <option value="never">仅核对回执，不切换窗口</option>
          </select>
        </Field>
      ) : (
        <Button onClick={() => patch(null)} variant="ghost" icon={Undo2}>
          清除单独规则，跟随全局
        </Button>
      )}
      {global && (
        <details>
          <summary>频率限制与适用范围</summary>
          <p>
            每次中断只尝试一次。每个会话 30 分钟内最多一次，本机 24 小时内最多
            12 次。额度中断最多等 8 天，网络中断最多等 1 小时。
          </p>
          <p>
            支持官方、CC Switch、RelayCore
            和其他第三方。子代理、Goal、用户取消和媒体不兼容不会自动重发。
          </p>
        </details>
      )}
    </div>
  );
}
function Inspection({ t, base }) {
  const a = useApp(),
    p = a.live.rules,
    g = p.adoptions?.[t.id],
    r = getRules(p, t),
    [label, color, j] = classify(t, p, a.live.jobs);
  const allowed = g?.eligible && g.turn === t.turn && !j;
  let explanation = j?.note || g?.reason || t.errorReason;
  if (!explanation)
    explanation = t.missing
      ? "搜索完整 ID 并刷新，查看本轮状态。"
      : !t.autoConfig
        ? "子代理、Goal 和不可直接输入的会话不参与自动续跑。"
        : !p.enabled
          ? "总开关已关闭。保存单独规则后，还需开启全局自动续跑。"
          : t.state === "尚无终态"
            ? "暂未确认本轮结束，不会把短暂无响应当成失败。"
            : "本轮没有符合条件的中断，不会发送消息。";
  async function adopt() {
    a.confirm(
      "接管这一次中断？",
      <>
        <Target t={t} />
        <p>
          {t.state} · 最晚 {date(g.expires)} 核验
        </p>
        <pre>{r.text}</pre>
        <small>条件已满足时可能立即投递。不会改动其他规则。</small>
      </>,
      "确认接管",
      async () => {
        const jobs = await a.plan("adopt", {
          ...t,
          confirmed: true,
          version: p.version,
        });
        a.patch({ jobs });
        return () =>
          a.go("jobs", {
            job: jobs.find(
              (z) =>
                z.target.id === t.id &&
                z.target.turn === t.turn &&
                z.mode === "auto",
            )?.key,
          });
      },
    );
  }
  return (
    <>
      <Target t={t} />
      {!t.missing && (
        <>
          <div className="row wrap">
            <Badge tone={color}>{t.state}</Badge>
            <small>
              {channels(t)} · {model(t) || "模型待核实"}
            </small>
          </div>
          <div className={"notice " + (allowed ? "blue" : color)}>
            <div className="row spread">
              <strong>
                {j
                  ? "本轮安排"
                  : allowed
                    ? "可以接管本轮"
                    : t.cause
                      ? "为什么还没续跑？"
                      : "本轮判断"}
              </strong>
              {j && <JobBadge j={j} />}
            </div>
            <p>
              {allowed
                ? t.compactProtection
                  ? "升级前压缩上下文时触发了额度保护。确认接管后才会安排续跑。"
                  : "这次中断尚未安排。确认接管后才会进入排班。"
                : explanation}
            </p>
            {j && pending(j) && <p>下次核验：{date(j.due, true)}</p>}
            {!!t.retryAt && <p>渠道允许重试：{date(t.retryAt, true)}</p>}
            {t.errorReason && t.errorReason !== explanation && (
              <small>{t.errorReason}</small>
            )}
            {allowed && (
              <Button
                variant="primary"
                disabled={!!a.draft || a.busy}
                onClick={adopt}
              >
                接管这一次中断
              </Button>
            )}
            {allowed && a.draft && <small>请先保存或还原规则。</small>}
            {j && <JobActions j={j} />}
          </div>
          <div className="row wrap">
            <Original t={t} />
            <Diagnostic t={t} />
            {t.direct && (
              <Button
                onClick={() => a.go("plan", { target: t, query: t.id })}
                icon={CalendarClock}
              >
                安排消息
              </Button>
            )}
          </div>
        </>
      )}
      {t.missing && <small>{explanation}</small>}
      {(t.autoConfig || base.overrides[t.id]) && (
        <>
          <div className="divide" />
          <div className="row spread">
            <h2>此会话规则</h2>
            <Badge>{base.overrides[t.id] ? "单独设置" : "跟随全局"}</Badge>
          </div>
        </>
      )}
    </>
  );
}
const blank = {
  spread: null,
  quota: null,
  network: null,
  text: "",
  minShort: null,
  minWeek: null,
};
function clean(policy) {
  function floor(v, optional) {
    if (v === "" || v == null) {
      if (optional) return null;
      throw Error("请填写两项全局额度门槛。");
    }
    if (!Number.isInteger(+v) || +v < 0 || +v > 99)
      throw Error("门槛必须是 0 到 99 的整数。");
    return +v;
  }
  const span = (v) => {
    if (!v?.length) return [];
    const [lo, hi] = v.map(Number);
    if (
      !Number.isInteger(lo) ||
      !Number.isInteger(hi) ||
      lo < 1 ||
      hi > 1800 ||
      lo > hi
    )
      throw Error("随机等待须为 1–1800 秒，最长不能小于最短。");
    return [lo, hi];
  };
  const { version, enabled, openAfter, network, quota, text } = policy;
  if (!text?.trim()) throw Error("请填写唤醒消息。");
  const levels = (p, opt) => ({
    minShort: floor(p.minShort, opt),
    minWeek: floor(p.minWeek, opt),
  });
  const overrides = {};
  for (const [id, o] of Object.entries(policy.overrides)) {
    const row = {
      name: o.name,
      spread: o.spread == null ? null : span(o.spread),
      network: o.network,
      quota: o.quota,
      text: o.text.trim(),
      ...levels(o, true),
    };
    if (
      row.spread != null ||
      row.network != null ||
      row.quota != null ||
      row.text ||
      row.minShort != null ||
      row.minWeek != null
    )
      overrides[id] = row;
  }
  return {
    enabled,
    openAfter,
    wakeStalled: !openAfter && !!policy.wakeStalled,
    network,
    quota,
    spread: span(policy.spread),
    text: text.trim(),
    version,
    overrides,
    ...levels(policy),
    confirmRoutes: true,
    confirmChannels: true,
    confirmed: true,
    switchWorker: !!policy.legacyWorker,
  };
}
export function Auto() {
  const a = useApp(),
    d = a.live,
    p = d.rules,
    base = a.draft || p;
  const [pick, choose] = useState(a.route.target),
    [focused, open] = useState(!!a.route.target);
  const t = pick && (d.items.find((x) => x.id === pick.id) || pick);
  const pane = useRef();
  const dirty = !!a.draft;
  const updated = dirty && p.version !== a.draft.version;
  function patch(delta) {
    if (!t) return a.edit({ ...base, ...delta });
    const m = { ...base.overrides };
    if (delta === null) delete m[t.id];
    else m[t.id] = { ...blank, ...m[t.id], name: t.name, ...delta };
    a.edit({ ...base, overrides: m });
  }
  function select(x) {
    choose(x);
    open(true);
    pane.current.scrollTop = 0;
  }
  async function review() {
    if (updated) throw Error("已保存的规则发生变化，请先还原草稿。");
    const data = clean(base),
      { effects, reviewed } = await a.plan("review", data);
    const changes = [
      ...new Set([...Object.keys(data.overrides), ...Object.keys(p.overrides)]),
    ].filter((id) => {
      const a = data.overrides[id],
        b = p.overrides[id];
      return (
        !a ||
        !b ||
        JSON.stringify(a.spread ?? null) !== JSON.stringify(b.spread ?? null) ||
        ["quota", "network", "text", "minWeek", "minShort"].some(
          (k) => (a[k] ?? null) !== (b[k] ?? null),
        )
      );
    });
    a.confirm(
      "核对续跑规则",
      <>
        <KV label="全局自动续跑">{data.enabled ? "开启" : "关闭"}</KV>
        <KV label="默认触发条件">
          {[data.quota ? "额度恢复" : "", data.network ? "网络中断" : ""]
            .filter(Boolean)
            .join("、") || "仅限单独设置"}
        </KV>
        <KV label="官方额度">
          {windows(d.quota)
            .map(
              (k) =>
                windowName(k) +
                " > " +
                (k === "short" ? data.minShort : data.minWeek) +
                "%",
            )
            .join(" · ")}
        </KV>
        <KV label="随机等待">
          {data.spread.length
            ? data.spread.join("–") + " 秒 · 新安排生效"
            : "关闭"}
        </KV>
        <KV label="入队后唤醒">
          {data.openAfter
            ? "立即打开 Codex"
            : data.wakeStalled
              ? "排队 20 秒仍未启动时打开一次"
              : "不切换窗口"}
        </KV>
        <pre>{data.text}</pre>
        {changes.map((id) => {
          const o = data.overrides[id],
            r = getRules(data, { id });
          return (
            <div key={id} className="record">
              <strong>{o?.name || p.overrides[id]?.name}</strong>
              <small>
                {o
                  ? "额度" +
                    (r.quota ? "开" : "关") +
                    " · 网络" +
                    (r.network ? "开" : "关") +
                    " · 高于 " +
                    r.minShort +
                    "% / " +
                    r.minWeek +
                    "%"
                  : "恢复跟随全局"}
              </small>
              {o && (
                <small>
                  随机等待：
                  {o.spread == null
                    ? "跟随全局"
                    : o.spread.length
                      ? o.spread.join("–") + " 秒"
                      : "关闭"}
                </small>
              )}
              {o?.text && <pre>{o.text}</pre>}
            </div>
          );
        })}
        <div className={"notice " + (effects.length ? "amber" : "green")}>
          <strong>
            {effects.length
              ? "会影响以下 " + effects.length + " 条自动安排"
              : "不会改动现有待执行安排"}
          </strong>
          {effects.map((x, i) => (
            <div key={i}>
              {x.change} · {x.name} · {x.id.slice(-8)}
            </div>
          ))}
        </div>
        <small>
          {p.legacyWorker && data.enabled ? "会尝试切换排班后台。" : ""}
          适用于本账号官方及第三方线路。既往中断需单独接管。真实投递可能消耗额度并执行工具。
        </small>
      </>,
      "确认保存",
      async () => {
        const rules = await a.plan("configure", { ...data, reviewed });
        a.patch({ rules });
        a.edit(null);
        a.toast("续跑规则已保存");
        return () => a.fetchPage();
      },
    );
  }
  return (
    <Split
      detail={focused}
      cls="ruleSplit"
      list={
        <Picker
          auto
          current={t}
          choose={select}
          global={() => select(null)}
          policy={base}
        />
      }
    >
      <div className="detailScroll" ref={pane}>
        <Back onClick={() => open(false)} />
        {updated && (
          <div className="notice amber">规则已被其他窗口更改，请先还原。</div>
        )}
        {p.held && (
          <div className="notice amber row spread">
            本机排班暂停中 <Control />
          </div>
        )}
        {!t ? (
          <>
            <div className="row spread">
              <h2>全局规则</h2>
              <Badge
                dot
                tone={
                  p.enabled && p.status === "监听中" && !p.held ? "green" : ""
                }
              >
                {p.enabled ? p.status || "等待确认" : "已关闭"}
              </Badge>
            </div>
            {p.enabled && p.channelsSince == null && (
              <div className="notice amber">
                重新核对并保存后，才能将第三方线路纳入续跑。
              </div>
            )}
            {p.enabled && p.nextSweep && !p.held && (
              <small className="watch">
                <Radio />
                会话变更时自动核验 · 下次补查 {time(p.nextSweep, true)}
              </small>
            )}
            <SettingsForm p={base} patch={patch} />
          </>
        ) : (
          <>
            <Inspection t={t} base={base} />
            {(t.autoConfig || base.overrides[t.id]) && (
              <SettingsForm
                p={base.overrides[t.id] || blank}
                t={t}
                patch={patch}
              />
            )}
          </>
        )}
      </div>
      <div className="footer">
        <small className="grow">
          {dirty
            ? "修改仅在本窗口保留"
            : Object.keys(p.overrides).length + " 条单独规则"}
        </small>
        <Button disabled={!dirty} onClick={() => a.edit(null)}>
          还原
        </Button>
        <Button
          variant="primary"
          icon={Save}
          onClick={review}
          disabled={
            a.busy ||
            updated ||
            (!dirty &&
              !(p.enabled && (p.channelsSince == null || p.legacyWorker)))
          }
        >
          核对并保存
        </Button>
      </div>
    </Split>
  );
}
const anchors = {
  available: "尽快核验",

  custom: "指定日期和时间",
};
const periods = {
  900: "15 分钟",
  3600: "1 小时",
  21600: "6 小时",
  86400: "1 天",
  691200: "8 天",
};
export function Composer() {
  const a = useApp(),
    d = a.live;
  const [focused, open] = useState(false);
  const c = {
    mode: "message",
    anchor: "available",
    time: "",
    grace: 86400,
    text: d.default,
    openAfter: false,
    targets: {},
    ...a.composer,
  };
  const patch = (v) => a.compose({ ...c, ...v });
  const targets = Object.values(c.targets).map((t) =>
      c.mode === "message" ? d.items.find((x) => x.id === t.id) || t : t,
    ),
    count = targets.length;
  function select(t) {
    const m = { ...c.targets };
    if (m[t.id]) delete m[t.id];
    else if (count >= 12) return a.toast("一次最多 12 个会话");
    else m[t.id] = t;
    patch({ targets: m });
  }
  const notify = c.mode === "notify";
  const resetOptions = Object.fromEntries(
    windows(d.quota)
      .filter(
        (k) => !a.stale && !d.quota.unavailable && d.quota[k]?.reset > now(),
      )
      .map((k) => ["reset-" + k, windowName(k) + "额度重置后"]),
  );
  const resetKey = c.anchor.startsWith("reset-") ? c.anchor.slice(6) : null;
  function review() {
    const due =
      c.anchor === "custom"
        ? new Date(c.time).getTime() / 1000
        : resetKey
          ? resetOptions[c.anchor]
            ? d.quota[resetKey].reset + 35
            : 0
          : now();
    if (!count || count > 12 || targets.some((x) => !canSelect(x, c.mode)))
      throw Error("请核对所选会话是否支持此方式。");
    if (!Number.isInteger(due) || (c.anchor !== "available" && due <= now()))
      throw Error("请设置未来的时间或重新核对额度。");
    const data = {
      mode: c.mode,
      anchor: resetKey ? "reset" : c.anchor,
      resetKey,
      due,
      targets: targets.map(({ id, turn }) => ({ id, turn })),
      text: notify ? "" : c.text.trim(),
      openAfter: !notify && c.openAfter,
      grace: +c.grace,
      confirmed: true,
      batch: crypto.randomUUID(),
    };
    if (!notify && !data.text) throw Error("请填写消息。");
    a.confirm(
      "确认排班",
      <>
        <KV label="方式">{modes[c.mode]}</KV>
        <KV label="首次核验">{date(due, true)}</KV>
        <KV label="最晚核验">{date(due + data.grace, true)}</KV>
        {targets.map((t) => (
          <Target t={t} key={t.id} />
        ))}
        {!notify && <pre>{data.text}</pre>}
        <small>
          {d.rules.held ? "本机排班暂停中。" : ""}
          {notify
            ? "只发本机提醒，不向会话发送消息。"
            : "条件允许时会向以上原会话投递，可能消耗额度。"}
          {data.openAfter ? "提交后会打开 Codex。" : ""}
        </small>
      </>,
      "保存排班",
      async () => {
        const jobs = await a.plan("save", data);
        a.patch({ jobs });
        a.compose(null);
        a.toast("已保存 " + count + " 条安排");
        return () => a.go("jobs", { filter: "due" });
      },
    );
  }
  return (
    <Split
      detail={focused}
      list={
        <>
          <Picker choose={select} selected={c.targets} mode={c.mode} />
          <div className="masterFoot">
            <small>已选择 {count} / 12</small>
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={() => {
                open(true);
                document.querySelector(".inspector select")?.focus();
              }}
            >
              填写安排
            </Button>
          </div>
        </>
      }
    >
      <div className="detailScroll">
        <Back onClick={() => open(false)} />
        <div className="row spread">
          <h2>发送安排</h2>
          {!!count && (
            <Button variant="ghost" onClick={() => patch({ targets: {} })}>
              清空选择
            </Button>
          )}
        </div>
        <div className="row wrap">
          {targets.map((t) => (
            <Button
              className="chip"
              title={t.name}
              key={t.id}
              onClick={() => select(t)}
            >
              <span className="trim">{t.name}</span>
              <X />
            </Button>
          ))}
          {!count && <small>请先从列表选择一个或多个会话。</small>}
        </div>
        <Field label="方式">
          <Select
            options={modes}
            value={c.mode}
            onChange={(mode) => patch({ mode })}
          />
        </Field>
        {targets.some((x) => !canSelect(x, c.mode)) && (
          <div className="notice amber">
            此模式需要支持限额守护的原轮次。请取消不适用的会话，或改为发送消息。
          </div>
        )}
        <small>
          {c.mode === "message"
            ? "普通补发不要求会话曾中断。排班到期后还会核验订阅额度。"
            : c.mode === "guard"
              ? "仅在所选原轮次确因额度失败时继续。"
              : "只在原轮次限额恢复时提醒，不发送消息。"}
        </small>
        <div className="two">
          <Field label="首次检查">
            <Select
              options={{
                ...anchors,
                ...resetOptions,
                ...(resetKey && !resetOptions[c.anchor]
                  ? { [c.anchor]: "周期已变化，请重选" }
                  : {}),
              }}
              value={c.anchor}
              onChange={(anchor) => patch({ anchor })}
            />
          </Field>
          <Field label="最多等待">
            <Select
              options={periods}
              value={c.grace}
              onChange={(grace) => patch({ grace })}
            />
          </Field>
        </div>
        {c.anchor === "custom" && (
          <Field label="本机时间">
            <input
              type="datetime-local"
              value={c.time}
              onChange={(e) => patch({ time: e.target.value })}
            />
          </Field>
        )}
        <MeterStrip />
        {d.quota.unavailable && d.quota.unavailable !== "loading" && (
          <div className="notice amber">
            无法核实订阅额度。普通补发会等待核验，和按第三方渠道时间处理的自动续跑不同。
          </div>
        )}
        {!notify && (
          <>
            <Field label="消息">
              <textarea
                maxLength={8000}
                rows={4}
                placeholder="输入需要补发的消息"
                value={c.text}
                onChange={(e) => patch({ text: e.target.value })}
              />
            </Field>
            <div className="row spread">
              <Button variant="link" onClick={() => patch({ text: d.default })}>
                填入默认消息
              </Button>
              <Button
                variant="link"
                write
                disabled={c.text === d.default || !c.text.trim()}
                onClick={async () => {
                  a.patch({
                    default: await a.plan("default", { value: c.text }),
                  });
                  a.toast("已设为排班默认消息");
                }}
              >
                设为默认
              </Button>
            </div>
            <Switch
              title="提交后打开原会话"
              hint="会将 Codex 切到前台"
              value={c.openAfter}
              onChange={(openAfter) => patch({ openAfter })}
            />
          </>
        )}
      </div>
      <div className="footer">
        <Button disabled={!a.composer} onClick={() => a.compose(null)}>
          重置
        </Button>
        <Button
          variant="primary"
          disabled={a.busy || !count}
          icon={CalendarClock}
          onClick={review}
        >
          核对排班{count ? " · " + count : ""}
        </Button>
      </div>
    </Split>
  );
}
