import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
} from "react";
import {
  LoaderCircle,
  X,
  Search,
  ChevronRight,
  Info,
  ArrowLeft,
  Inbox,
  Check,
  RefreshCw,
  ExternalLink,
} from "lucide-react";

export const App = createContext(null),
  useApp = () => useContext(App);
export const host = window.chrome.webview;
let counter = 0;
const calls = new Map();
export const events = new EventTarget();
host.addEventListener("message", ({ data }) => {
  if (data.navigation || data.changed || data.sampleReady || data.sourceChanged) {
    events.dispatchEvent(new CustomEvent("host", { detail: data }));
    return;
  }
  const cb = calls.get(data.id);
  if (cb) {
    calls.delete(data.id);
    cb(data);
  }
});
export function rpc(ns, op, data = {}) {
  return new Promise((resolve, reject) => {
    const id = ++counter;
    const timer = setTimeout(() => {
      calls.delete(id);
      reject(Error("响应超时。若已提交，请先核对原记录，不要重复发送。"));
    }, 78000);
    calls.set(id, (r) => {
      clearTimeout(timer);
      r.error
        ? reject(Object.assign(Error(r.error), { code: r.code }))
        : resolve(r.value);
    });
    host.postMessage({ id, ns, op, data });
  });
}
export const desk = (op, data) => rpc("desk", op, data);
export const now = () => Math.floor(Date.now() / 1000);
const pad = (n) => String(n).padStart(2, "0");
export function time(t, full = false) {
  if (!t) return "—";
  const d = new Date(t * 1000);
  return (
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes()) +
    (full ? ":" + pad(d.getSeconds()) : "")
  );
}
export function date(t, full = false) {
  if (!t) return "—";
  const d = new Date(t * 1000),
    a = new Date(),
    day = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()),
    diff = day(d) - day(a);
  return (
    (diff === 0
      ? "今天"
      : diff === 86400000
        ? "明天"
        : diff === -86400000
          ? "昨天"
          : d.getMonth() + 1 + " 月 " + d.getDate() + " 日") +
    " " +
    time(t, full)
  );
}
export const when = (t) =>
  new Date((t - new Date(t * 1000).getTimezoneOffset() * 60) * 1000)
    .toISOString()
    .slice(0, 16);
export function duration(s) {
  if (s <= 0) return "已到时间";
  if (s < 60) return "不到 1 分钟";
  const m = Math.round(s / 60),
    d = Math.floor(m / 1440),
    h = Math.floor(m / 60) % 24;
  return d
    ? d + " 天" + (h ? " " + h + " 小时" : "")
    : (h ? h + " 小时 " : "") + (m % 60 ? (m % 60) + " 分钟" : "");
}
export const fmt = (n) =>
  Number.isFinite(n) ? Number(n.toFixed(2)).toLocaleString("zh-CN") : "—";
export const pct = (n) => (Number.isFinite(n) ? fmt(n) + "%" : "—");
export const channels = (x) =>
  ({
    direct: "官方直连",
    relay: "RelayCore",
    third: x.destination ? "CC Switch 第三方" : x.provider || "第三方",
    protected: "CC Switch 官方",
    switch: "CC Switch 官方",
    unverified: "本机代理 · 待核实",
  })[x.route] ||
  x.provider ||
  "线路未知";
export const third = (x) =>
  ["third", "relay"].includes(x.route) && !x.protection;
export const model = (x) =>
  [x.routeModel || x.model, x.effort].filter(Boolean).join(" · ");
export const states = {
  waiting: "等待条件",
  ready: "待核验",
  paused: "已暂停",
  unknown: "投递待确认",
  queued: "已入队",
  seen: "已启动",
  completed: "轮次结束",
  failed: "失败",
  skipped: "已跳过",
  expired: "已过期",
  cancelled: "已撤销",
  interrupted: "已中断",
  notified: "已提醒",
  unconfirmed: "尚未确认",
};
export const kind = (j) =>
  ({
    message: "定时消息",
    guard: "限额续跑",
    notify: "额度提醒",
    auto: j.target.cause === "network" ? "网络续跑" : "额度续跑",
  })[j.mode] || "安排";
export const tone = (s) =>
  ["paused", "skipped", "waiting", "expired"].includes(s)
    ? "amber"
    : ["unknown", "failed", "interrupted"].includes(s)
      ? "red"
      : ["ready", "queued", "seen"].includes(s)
        ? "blue"
        : ["completed", "notified"].includes(s)
          ? "green"
          : "";
export const pending = (j) => ["waiting", "ready"].includes(j.state);
export const checking = (j) => ["queued", "seen", "unknown"].includes(j.state);
export const actionNeeded = (j) =>
  ["paused", "failed", "unknown", "interrupted"].includes(j.state) ||
  (j.state === "queued" && !j.checkAt);
export function useTick(period = 1000) {
  const [at, set] = useState(now);
  const { hidden } = useApp();
  useEffect(() => {
    if (!hidden) {
      set(now());
      const timer = setInterval(() => set(now()), period);
      return () => clearInterval(timer);
    }
  }, [period, hidden]);
  return at;
}
export function useLoad(get, deps = [], reset = false) {
  const [value, set] = useState(),
    [busy, loading] = useState(true),
    [error, fail] = useState(""),
    ticket = useRef(0);
  async function reload() {
    const t = ++ticket.current;
    loading(true);
    fail("");
    try {
      const v = await get();
      if (t === ticket.current) set(v);
      return v;
    } catch (e) {
      if (t === ticket.current) fail(e.message);
    } finally {
      if (t === ticket.current) loading(false);
    }
  }
  useEffect(() => {
    if (reset) set(undefined);
    reload();
    return () => {
      ticket.current++;
    };
  }, deps);
  return { value, set, busy, error, reload };
}
export function Button({
  icon: I,
  children,
  onClick,
  variant = "",
  className = "",
  busy = false,
  disabled,
  title,
  write = false,
  ...props
}) {
  const app = useApp(),
    [running, set] = useState(false),
    guard = useRef(false);
  async function click(e) {
    if (!onClick || guard.current || busy || disabled) return;
    guard.current = true;
    set(true);
    try {
      if (write) await app.write(() => onClick(e));
      else await onClick(e);
    } catch (err) {
      app.alert(err.message || String(err));
    } finally {
      guard.current = false;
      set(false);
    }
  }
  return (
    <button
      type="button"
      data-help={title}
      aria-label={!children ? title : undefined}
      className={
        "btn " + variant + " " + className + (!children ? " iconOnly" : "")
      }
      disabled={busy || disabled || running}
      aria-busy={busy || running}
      onClick={click}
      {...props}
    >
      {busy || running ? <LoaderCircle className="spin" /> : I ? <I /> : null}
      {children}
    </button>
  );
}
export const Refresh = ({ onClick, busy }) => (
  <Button icon={RefreshCw} title="刷新" busy={busy} onClick={onClick} />
);
export function Badge({ children, tone = "", dot = false }) {
  return (
    <span className={"badge " + tone}>
      {dot && <i />}
      {children}
    </span>
  );
}
export function Hint({ text }) {
  return (
    <span tabIndex="0" className="hint" aria-label={text} data-help={text}>
      <Info size={14} />
    </span>
  );
}
export function Empty({ children, action, loading = false }) {
  return (
    <div className="empty">
      {loading ? <LoaderCircle className="spin" /> : <Inbox />}
      <div>{children}</div>
      {action}
    </div>
  );
}
export const Load = ({ msg = "正在读取…" }) => <Empty loading>{msg}</Empty>;
export function ErrorBox({ message, retry }) {
  return message ? (
    <div className="error" role="alert">
      <span>{message}</span>
      {retry && <Button onClick={retry}>重试</Button>}
    </div>
  ) : null;
}
export function Tabs({ list, value, onChange, label, cls = "" }) {
  return (
    <div className={"tabs " + cls} role="group" aria-label={label}>
      {list.map(([k, v, n]) => (
        <button
          type="button"
          aria-pressed={k === value}
          key={k}
          onClick={() => onChange(k)}
        >
          {v}
          {n != null && <em>{n}</em>}
        </button>
      ))}
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  onSearch,
  placeholder = "搜索标题或 ID",
  focus = false,
}) {
  const ref = useRef();
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <div className="search">
      <Search />
      <input
        ref={ref}
        aria-label={placeholder}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") onSearch?.();
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            onChange("");
          }
        }}
      />
      {value && (
        <Button
          title="清空搜索"
          icon={X}
          variant="ghost"
          onClick={() => onChange("")}
        />
      )}
    </div>
  );
}
export function Switch({ value, onChange, title, hint, disabled = false }) {
  return (
    <label className="toggle">
      <div className="grow">
        <strong>{title}</strong>
        {hint && <small>{hint}</small>}
      </div>
      <input
        role="switch"
        type="checkbox"
        checked={!!value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <i />
    </label>
  );
}
export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Select({ options, value, onChange, ...props }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
export function KV({ label, children }) {
  return (
    <div className="kv">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}
export function Back({ onClick }) {
  return (
    <Button className="back" variant="ghost" icon={ArrowLeft} onClick={onClick}>
      返回列表
    </Button>
  );
}
export function Split({ list, children, detail = false, cls = "" }) {
  return (
    <div className={"split " + cls + (detail ? " focused" : "")}>
      <section className="master">{list}</section>
      <section className="inspector">{children}</section>
    </div>
  );
}
export function Entry({
  active,
  title,
  sub,
  tag,
  icon: I,
  checked,
  tone = "",
  onClick,
  tooltip,
  ...props
}) {
  const ref = useRef();
  return (
    <button
      ref={ref}
      type="button"
      className={"entry " + (active ? "on" : "")}
      data-help={tooltip || undefined}
      aria-pressed={!!active}
      onClick={onClick}
      {...props}
    >
      {checked != null ? (
        <span className={"tick " + (checked ? "checked" : "")}>
          {checked && <Check />}
        </span>
      ) : I ? (
        <span className={"itemIcon " + tone}>
          <I />
        </span>
      ) : null}
      <div className="grow">
        <strong
          className="trim"
          data-clipped={typeof title === "string" ? title : undefined}
        >
          {title}
        </strong>
        {sub && (
          <small
            className="trim"
            data-clipped={typeof sub === "string" ? sub : undefined}
          >
            {sub}
          </small>
        )}
      </div>
      {tag}
      {checked == null && <ChevronRight className="chev" />}
    </button>
  );
}
export function Target({ t }) {
  return (
    <div className="target">
      <strong>{t.name}</strong>
      <small className="id">{t.id}</small>
    </div>
  );
}
export function Original({ t }) {
  const a = useApp();
  return (
    <Button
      icon={ExternalLink}
      title="在 Codex 中打开此会话"
      onClick={() => a.plan("open", { id: t.id })}
    >
      打开原会话
    </Button>
  );
}
export function Dialog({ spec }) {
  const app = useApp(),
    ref = useRef();
  useLayoutEffect(() => {
    const n = ref.current;
    n.showModal();
    return () => n.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        app.close();
      }}
      aria-labelledby="dialogName"
      className={spec.wide ? "wide" : ""}
    >
      <div className="dh">
        <h2 id="dialogName">{spec.title}</h2>
        <Button
          disabled={app.lock}
          title="关闭"
          variant="ghost"
          icon={X}
          onClick={app.close}
        />
      </div>
      <div className="dc" inert={!!app.lock}>
        {spec.body}
      </div>
      {app.err && <ErrorBox message={app.err} />}
      {!spec.custom && (
        <div className="footer">
          <Button disabled={app.lock} onClick={app.close}>
            {spec.run ? "取消" : "关闭"}
          </Button>
          {spec.run && (
            <Button
              write
              variant={spec.danger ? "danger" : "primary"}
              onClick={async () => {
                const next = await spec.run();
                app.dismiss();
                if (next) setTimeout(() => app.after(next), 0);
              }}
            >
              {spec.ok || "确认"}
            </Button>
          )}
        </div>
      )}
    </dialog>
  );
}
export { TipLayer } from "./inspection";
