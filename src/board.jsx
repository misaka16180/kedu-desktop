import { useState, useMemo, useEffect, useRef } from "react";
import {
  ChartNoAxesCombined,
  CircleCheck,
  Clock3,
  ArrowRight,
  Pause,
  Play,
  CalendarClock,
  MailCheck,
  RefreshCw,
  AlarmClock,
  SquarePen,
  Trash2,
  Plus,
  ChevronRight,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
  Send,
  TriangleAlert,
  Monitor,
  Radio,
  Cable,
  History,
  MessagesSquare,
  Undo2,
  ArrowUpRight,
  Activity,
  X,
  CalendarDays,
  Hourglass,
  Bot,
  Timer,
  ChevronsUpDown,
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
  useApp,
  useLoad,
  useTick,
  desk,
  host,
  states,
  tone,
  kind,
  fmt,
  now,
  time,
  date,
  when,
  pending,
  checking,
  actionNeeded,
  channels,
  duration,
  model,
} from "./core";
import { Meters } from "./usage";
import "./continuity.css";
import { BridgeGuide, BridgePrompt } from "./bridge";

const jobTitle = (j) => j.target.name || "未命名会话";
function byDue(a, b) {
  return a.due - b.due;
}
function byUpdate(a, b) {
  return b.updated - a.updated;
}
export function queueState(q) {
  if (!q) return ["暂时无法读取后台状态", ""];
  if (q.held) return ["本机排班已暂停", "amber", "resume", "恢复排班"];
  if (q.old) return ["旧版后台仍在运行", "amber"];
  if (!q.worker && (q.watch || q.due))
    return ["排班后台未运行", "red", "start", "启动后台"];
  if (q.worker) return ["后台运行中", "green", "hold", "暂停排班"];
  return ["没有需要运行的排班", ""];
}
export function Control() {
  const a = useApp(),
    [label, color, action, title] = queueState(a.overview?.queue);
  if (!action) return <Badge tone={color}>{label}</Badge>;
  return (
    <Button
      icon={action === "hold" ? Pause : Play}
      onClick={() =>
        a.confirm(
          title + "？",
          <>
            <p>
              {action === "hold"
                ? "暂停这台电脑上所有账号的排班和自动续跑，保留原规则及截止时间。已入队的消息不受影响。"
                : "本机所有账号恢复核验。已经到期并且符合条件的任务可能立即投递。"}
            </p>
            <small>不会停止 Codex、主会话或外部接入。</small>
          </>,
          title,
          async () => {
            await desk("control", { action, confirmed: true });
            a.toast("已提交后台操作");
            return () => a.fetchPage();
          },
          action === "hold",
        )
      }
    >
      {title}
    </Button>
  );
}
function Remaining({ due }) {
  const t = useTick(),
    s = Math.max(0, due - t),
    digits = (n) => String(n).padStart(2, "0");
  return (
    <div
      className="counter"
      data-help={date(due, true) + " 核验，不代表发送成功"}
    >
      {s > 0 ? (
        <>
          {s >= 86400 && <small>{Math.floor(s / 86400)} 天 </small>}
          {digits(Math.floor(s / 3600) % 24)}
          <i>:</i>
          {digits(Math.floor(s / 60) % 60)}
          <i>:</i>
          {digits(s % 60)}
        </>
      ) : (
        <small>已到核验时间</small>
      )}
    </div>
  );
}
function protectionSummary(r) {
  const exceptions = Object.values(r.overrides || {});
  const triggers = [r.quota && "额度恢复", r.network && "网络中断"].filter(Boolean);
  if (triggers.length) {
    return "符合条件的主会话 · " + triggers.join("、") +
      (exceptions.length ? " · " + exceptions.length + " 条单独规则优先" : " · 含新会话");
  }
  const selected = exceptions.filter((e) => e.quota || e.network);
  if (selected.length === 1)
    return "仅「" + (selected[0].name || "未命名会话") + "」 · " +
      [selected[0].quota && "额度恢复", selected[0].network && "网络中断"].filter(Boolean).join("、");
  return "仅单独开启的 " + selected.length + " 条主会话";
}
function continuityState(q, r, scheduled) {
  if (q?.held || r.held)
    return ["本机排班已暂停", "amber", "恢复后会重新核验到期任务，已入队的消息不受影响。"];
  if (!q)
    return ["后台状态未知", "", "暂时无法核对本机进程，请查看运行状态。"];
  if (q.old || r.legacyWorker)
    return ["旧版后台仍在运行", "amber", "请在自动续跑页核对后台版本。"];
  if ((r.enabled || scheduled) && !q.worker)
    return ["后台未运行", "red", "启动后台后才能核验任务。"];
  if (!r.enabled)
    return scheduled
      ? ["仅排班", "", "当前账号未开启自动续跑，已有安排按各自条件核验。"]
      : ["自动续跑未开启", "", "选择哪些中断可以自动接续。已有的中断需在规则中单独接管。"];
  if (r.status?.startsWith("监听中"))
    return ["正在监听会话中断", "green", protectionSummary(r)];
  return [r.status || "等待后台确认", "amber", "请核对监听状态和当前账号的续跑规则。"];
}

function featuredTask(j) {
  if (j.state === "unknown") return "投递结果未知 · 需核对";
  if (j.state === "queued") return j.checkAt ? "已提交待确认" : "已入队 · 待唤醒";
  if (j.state === "seen") return "已启动 · 等待结束";
  if (j.state === "paused") return "任务已暂停";
  if (actionNeeded(j)) return "需核对 · " + statusTitle(j.state);
  return states[j.state];
}

function Next({ list, status }) {
  const a = useApp(),
    q = a.overview?.queue,
    { jobs, rules: r } = a.live;
  const [title, color, description] = status;
  const review = jobs.filter(actionNeeded).sort(byUpdate);
  const j = review.find((x) => x.state === "unknown") ||
    jobs.filter(checking).sort(byUpdate)[0] || list[0] || review[0];
  const rules = () => r.enabled ? a.go("auto") : a.go("auto", { guide: true });
  const openJob = () => a.go("jobs", { job: j.key });
  const inspect = !q || q.old || r.legacyWorker;
  const blocked = inspect || q.held || r.held || !q.worker;
  const primaryJob = r.enabled && j && !pending(j);
  const scope = r.enabled ? "自动续跑已开启" : list.length ? "仅排班" : "自动续跑未开启";
  const canControl = !inspect && !(r.held && !q.held) && queueState(q)[2];
  const showProcess = inspect || (blocked && !canControl && (r.enabled || list.length > 0));
  const taskButton = j && (
    <Button variant={primaryJob ? "primary" : ""} onClick={openJob}>
      {checking(j) ? "查看回执" : actionNeeded(j) ? "核对任务" : "查看安排"}
    </Button>
  );
  return (
    <div className="next continuity">
      <div className="row spread wrap">
        <div className="eyebrow">
          {color === "green" ? <Radio /> : <ShieldCheck />}
          当前账号 · {blocked && title !== scope ? scope : "自动续跑与排班"}
        </div>
        {canControl && <Control />}
      </div>
      <button className="feature" onClick={inspect ? () => a.go("settings") : rules}>
        <div className="grow">
          <div className={"bigTitle " + (color ? "ink " + color : "")}>{title}</div>
          <span>{description}</span>
        </div>
        <ChevronRight />
      </button>
      {j && (
        <button className="continuityJob" onClick={openJob}>
          <div className="grow">
            <b className="trim" data-clipped={jobTitle(j)}>
              {featuredTask(j)} · {jobTitle(j)}
            </b>
            <small className="trim">
              {kind(j)} · {j.state === "unknown" ? "先查原回执，请勿重复提交" : pending(j)
                ? (blocked ? "原定 " : "下次核验 ") + date(j.due)
                : j.note || date(j.updated)}
            </small>
          </div>
          {pending(j) && !blocked ? <Remaining due={j.due} /> : <ChevronRight />}
        </button>
      )}
      <div className="row wrap">
        {primaryJob && taskButton}
        <Button
          variant={!r.enabled || (!primaryJob && !blocked) ? "primary" : ""}
          icon={ShieldCheck}
          onClick={rules}
          title={Object.keys(r.overrides || {}).length + " 个会话有单独规则"}
        >
          {r.enabled ? "续跑规则" : "设置自动续跑"}
        </Button>
        {!primaryJob && taskButton}
        <Button icon={Plus} onClick={() => a.go("plan")}>新建排班</Button>
        {showProcess && <Button onClick={() => a.go("settings")}>查看进程</Button>}
      </div>
      <div className="row wrap continuityLinks">
        <Button variant="link" icon={MessagesSquare} onClick={() => a.go("chat")}>
          接续已有会话
        </Button>
        <Button variant="link" icon={Bot} onClick={() => a.go("agents")}>
          给子代理发消息
        </Button>
        <Button variant="link" icon={Cable} onClick={() => a.go("settings", { bridge: true })}>
          配置 Bridge 插件
        </Button>
      </div>
    </div>
  );
}

const statusTitle = (s) => (s === "superseded" ? "已有新轮次" : states[s] || s);
const displayState = (j) =>
  j.outcome?.code === "newer_turn" ? "superseded" : j.state;
const displayTone = (j) =>
  displayState(j) === "superseded" ? "blue" : tone(j.state);
export function JobBadge({ j }) {
  if (j.state === "queued" && !j.checkAt)
    return (
      <Badge tone="amber" dot>
        待唤醒
      </Badge>
    );
  if (j.state === "seen" && j.activityAt)
    return (
      <Badge tone="green" dot>
        已核实执行
      </Badge>
    );
  if (j.outcome?.code === "newer_turn")
    return (
      <Badge tone="blue" dot>
        已有新轮次
      </Badge>
    );
  return (
    <Badge tone={tone(j.state)} dot>
      {statusTitle(j.state)}
    </Badge>
  );
}
function jobIcon(j) {
  return j.outcome?.code === "newer_turn"
    ? MessagesSquare
    : j.mode === "message"
      ? Send
      : j.mode === "notify"
        ? AlarmClock
        : j.target.cause === "network"
          ? WifiOff
          : ShieldCheck;
}
export function JobLine({ j, active = false, onClick, ...props }) {
  return (
    <Entry
      icon={jobIcon(j)}
      tag={<JobBadge j={j} />}
      active={active}
      title={jobTitle(j)}
      tone={displayTone(j)}
      sub={[date(pending(j) ? j.due : j.updated), kind(j), j.note]
        .filter(Boolean)
        .join(" · ")}
      onClick={onClick}
      {...props}
    />
  );
}
function ActivityPlot({ items, at, hours, focus, setFocus, hover, setHover }) {
  const bins = Array.from({ length: hours }, (_, i) => ({
    end: at - (hours - i - 1) * 3600,
    rows: [],
  }));
  for (const j of items) {
    const b = bins[hours - 1 - Math.floor((at - j.updated) / 3600)];
    if (b) b.rows.push(j);
  }
  const max = Math.max(1, ...bins.map((b) => b.rows.length));
  const selected = bins[hover ?? focus];
  const refs = useRef([]);
  const legends = {
    green: "结束",
    red: "需核对",
    blue: "待回执",
    amber: "跳过或过期",
    "": "撤销",
  };
  return (
    <div className="histogram">
      <div className="row histInfo">
        {selected ? (
          <>
            <b>
              {time(selected.end - 3600)} – {time(selected.end)}
            </b>
            <span>{selected.rows.length} 条</span>
            {[...new Set(selected.rows.map(displayState))]
              .slice(0, 3)
              .map((k) => (
                <Badge key={k} tone={k === "superseded" ? "blue" : tone(k)}>
                  {statusTitle(k)}{" "}
                  {selected.rows.filter((j) => displayState(j) === k).length}
                </Badge>
              ))}
          </>
        ) : (
          <small>每栏 1 小时 · 点击查看该时段的任务</small>
        )}
        {focus != null && (
          <Button
            icon={X}
            title="清除时段"
            variant="ghost"
            onClick={() => {
              setHover(null);
              setFocus(null);
            }}
          />
        )}
      </div>
      <div className="bins" onMouseLeave={() => setHover(null)}>
        {bins.map(({ rows, end }, i) => (
          <button
            ref={(el) => (refs.current[i] = el)}
            key={i}
            type="button"
            className={"bin " + (i === hover || i === focus ? "over" : "")}
            aria-pressed={i === focus}
            aria-label={
              date(end - 3600) + " 至 " + time(end) + "，" + rows.length + " 条"
            }
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                refs.current[i + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
              }
            }}
            onClick={() => {
              setHover(null);
              setFocus(i === focus ? null : i);
            }}
          >
            {Object.keys(legends).map((t) => {
              const count = rows.filter((j) => displayTone(j) === t).length;
              return count ? (
                <i
                  className={"bar " + t}
                  key={t}
                  style={{ height: (count * 92) / max + "%" }}
                />
              ) : null;
            })}
          </button>
        ))}
      </div>
      <div className="axis">
        <span>{time(at - hours * 3600)}</span>
        <span>{time(at - hours * 1800)}</span>
        <span>{time(at)}</span>
      </div>
    </div>
  );
}
function ActivityList() {
  const a = useApp(),
    [h, H] = useState(12),
    [slice, choose] = useState(null),
    [hover, set] = useState(null),
    [filter, select] = useState("recent");
  const all = a.live.jobs,
    at = slice?.at || a.live.at,
    focus = slice?.i;
  const items = all
    .filter(
      (j) =>
        !pending(j) &&
        j.state !== "paused" &&
        j.updated > at - h * 3600 &&
        j.updated <= at,
    )
    .sort(byUpdate);
  const f = (j) => h - 1 - Math.floor((at - j.updated) / 3600),
    matches = items.filter((j) => focus == null || f(j) === focus);
  const plans = all.filter(pending).sort(byDue),
    review = all.filter(actionNeeded).sort(byUpdate);
  const rows =
    filter === "upcoming" ? plans : filter === "review" ? review : matches;
  const [limit, more] = useState(8);
  function reset() {
    choose(null);
    set(null);
    more(8);
  }
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape" && !a.dialog) reset();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [a.dialog]);
  return (
    <div className="paper activity">
      <div className="row spread wrap">
        <Tabs
          label="任务范围"
          value={filter}
          onChange={(k) => {
            reset();
            select(k);
          }}
          list={[
            ["recent", "最近动态", items.length],
            ["upcoming", "待执行", plans.length],
            ["review", "需核对", review.length],
          ]}
        />
        {filter === "recent" && (
          <Select
            aria-label="显示时段"
            value={h}
            onChange={(s) => {
              reset();
              H(+s);
            }}
            options={{ 6: "近 6 小时", 12: "近 12 小时", 24: "近 24 小时" }}
          />
        )}
      </div>
      {filter === "recent" && items.length > 0 && (
        <ActivityPlot
          items={items}
          at={at}
          hours={h}
          focus={focus}
          setFocus={(i) => {
            choose(i == null ? null : { i, at });
            more(8);
          }}
          hover={hover}
          setHover={set}
        />
      )}
      <div className="rows">
        {rows.slice(0, limit).map((j) => (
          <JobLine
            key={j.key}
            j={j}
            active={filter === "recent" && hover === f(j)}
            onMouseEnter={() => filter === "recent" && set(f(j))}
            onMouseLeave={() => set(null)}
            onClick={() => a.go("jobs", { job: j.key })}
          />
        ))}
        {!rows.length && (
          <Empty
            action={
              focus != null ? (
                <Button onClick={reset}>返回整个时段</Button>
              ) : filter === "recent" && plans.length ? (
                <Button onClick={() => select("upcoming")}>查看待执行</Button>
              ) : null
            }
          >
            {filter === "review"
              ? "暂时没有要处理的任务"
              : filter === "upcoming"
                ? "还没有待执行的安排"
                : focus != null
                  ? "这一小时没有任务更新"
                  : "这段时间没有投递记录"}
          </Empty>
        )}
      </div>
      <div className="row spread">
        {rows.length > limit ? (
          <Button variant="ghost" onClick={() => more(limit + 10)}>
            再看 10 条
          </Button>
        ) : (
          <small>仅当前账号 · 每条任务只计最近状态</small>
        )}
        <Button icon={ArrowUpRight} variant="link" onClick={() => a.go("jobs")}>
          全部记录
        </Button>
      </div>
    </div>
  );
}
export function Board() {
  const a = useApp(),
    q = a.overview?.queue,
    js = a.live.jobs;
  const list = js.filter(pending).sort(byDue),
    r = a.live.rules;
  const status = continuityState(q, r, list.length);
  const [bg, color] = queueState(q);
  const paused = r.held || q?.held;
  return (
    <div className="scroll">
      <div className="dashboard">
        <div className="stack">
          <Next list={list} status={status} />
          <BridgePrompt />
          <ActivityList />
        </div>
        <div className="stack">
          <div className="paper">
            <div className="row spread">
              <h2>订阅额度</h2>
              <Button
                variant="link"
                onClick={() => a.go("usage")}
                icon={ChartNoAxesCombined}
              >
                额度预测
              </Button>
            </div>
            <Meters vertical />
          </div>
          <div className="paper">
            <div className="row spread">
              <h2>运行状态</h2>
              <Button
                className="ghost"
                icon={SlidersHorizontal}
                title="进程与服务"
                onClick={() => a.go("settings")}
              />
            </div>
            {[
              [
                Monitor,
                "本机后台",
                paused ? "已暂停" : !q || q.old ? bg : q.worker ? "运行中" : "未运行",
                paused ? "amber" : color,
                "settings",
              ],
              [
                Radio,
                "自动续跑",
                !r.enabled ? "未开启" : paused ? "已暂停" : status[1] === "green" ? "监听中" : status[0],
                r.enabled ? status[1] : "",
                "auto",
              ],
              [
                MailCheck,
                "待查回执",
                js.filter(checking).length + " 条",
                "blue",
                "jobs",
              ],
            ].map(([I, title, label, t, p]) => (
              <button
                key={title}
                className="health"
                onClick={() =>
                  a.go(p, p === "jobs" ? { filter: "receipt" } : {})
                }
              >
                <I />
                <span>{title}</span>
                <span className={"trim ink " + t} data-clipped={label}>
                  {label}
                </span>
                <ChevronRight />
              </button>
            ))}
            <BridgePrompt compact />
          </div>
        </div>
      </div>
    </div>
  );
}
function Editor({ j }) {
  const a = useApp(),
    [due, set] = useState(when(Math.max(j.start || j.due, now() + 600))),
    [text, edit] = useState(j.text);
  const dt = new Date(due).getTime() / 1000;
  return (
    <>
      <Target t={j.target} />
      <Field label="改到（本机时间）">
        <input
          type="datetime-local"
          value={due}
          onChange={(e) => set(e.target.value)}
        />
      </Field>
      {j.mode !== "notify" && (
        <Field label="消息">
          <textarea
            value={text}
            maxLength={8000}
            onChange={(e) => edit(e.target.value)}
          />
        </Field>
      )}
      <small>
        保留原等待时长{j.state === "paused" ? "，此任务仍会暂停" : ""}
        。改期后请在任务记录查看核验时间。
      </small>
      <div className="footer">
        <Button disabled={a.lock} onClick={a.close}>
          取消
        </Button>
        <Button
          variant="primary"
          write
          disabled={
            !Number.isInteger(dt) ||
            dt <= now() ||
            (j.mode !== "notify" && !text?.trim())
          }
          onClick={async () => {
            await change(a, j, "edit", { due: dt, text });
            a.dismiss();
          }}
        >
          保存改期
        </Button>
      </div>
    </>
  );
}
async function change(a, j, action, extra) {
  const jobs = await a.plan(action === "receipt" ? "receipt" : "change", {
    key: j.key,
    version: j.version,
    action,
    ...extra,
  });
  a.patch({ jobs, at: now() });
  a.toast(action === "receipt" ? "已核对原投递编号" : "已更新排班");
  a.invalidate();
}
export function Diagnostic({ t, job }) {
  const a = useApp();
  async function inspect() {
    const d = await a.plan("diagnostic", {
      id: t.id,
      ...(job && { receiptKey: job.key }),
    });
    const titles = {
      selected: "所选轮次",
      lastQuota: "最近额度中断",
      lastFailure: "最近失败",
      lastCompactFailure: "最近压缩失败",
      lastAudioCompleted: "最近含音频的已完成轮次",
      lastAudioRejected: "最近音频拒绝",
    };
    const found = Object.keys(titles).filter((k) => d[k]);
    a.modal(
      "本机诊断",
      <>
        <Target t={t} />
        {found.map((k) => {
          const v = d[k];
          return (
            <div className="record" key={k}>
              <strong>
                {titles[k]} · {states[v.status] || v.status}
              </strong>
              <small>
                {[
                  date(v.at, true),
                  v.model,
                  v.http ? "HTTP " + v.http : "",
                  v.audioRejected ? "拒绝音频" : "",
                  v.errorClass,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              <div className="id">{v.turnId}</div>
            </div>
          );
        })}
        {!found.length && <Empty>没有匹配的终态记录</Empty>}
        <small>
          {d.partial ? "部分记录无法读取。" : ""}
          只读本机记录，不会重新投递或探测模型。
        </small>
      </>,
    );
  }
  return (
    <Button icon={Activity} onClick={inspect}>
      本机诊断
    </Button>
  );
}
export function JobActions({ j, keepSelection }) {
  const a = useApp(),
    open = pending(j) || j.state === "paused",
    paused = j.state === "paused";
  const confirm = (action, title, body) =>
    a.confirm(
      title + "？",
      <>
        <Target t={j.target} />
        <p>{body}</p>
      </>,
      title,
      async () => {
        await change(a, j, action);
        if (action === "resume") keepSelection?.();
      },
      action === "cancel",
    );
  return (
    <div className="row wrap">
      {checking(j) && (
        <Button
          write
          variant="primary"
          icon={RefreshCw}
          onClick={() => change(a, j, "receipt")}
        >
          查原回执
        </Button>
      )}
      {open && (
        <>
          {paused ? (
            <Button
              icon={Play}
              variant="primary"
              onClick={() =>
                confirm(
                  "resume",
                  "恢复任务",
                  "如果已到时间，且当前条件符合，可能立即投递。",
                )
              }
            >
              恢复
            </Button>
          ) : (
            <Button
              write
              icon={Pause}
              onClick={async () => {
                await change(a, j, "pause");
                keepSelection?.();
              }}
            >
              暂停
            </Button>
          )}
          {j.mode !== "auto" && (
            <Button
              icon={SquarePen}
              onClick={() =>
                a.modal("调整排班", <Editor j={j} />, { custom: true })
              }
            >
              改期
            </Button>
          )}
          <Button
            icon={Trash2}
            variant="ghost negative"
            onClick={() =>
              confirm(
                "cancel",
                "撤销安排",
                "只撤销这一条尚未投递的安排，不会关闭其他规则。",
              )
            }
          >
            撤销
          </Button>
        </>
      )}
      {j.turnId && <Diagnostic t={j.target} job={j} />}
    </div>
  );
}
function Timeline({ j }) {
  const x = j.outcome,
    t = j.target;
  if (!x) return null;
  if (x.code === "legacy")
    return <small>只知道这次未投递。没有足够的同轮记录支持旧版的判断。</small>;
  if (x.code !== "newer_turn") return null;
  const earlier = j.due - x.started;
  return (
    <div className="trail">
      <div className="row spread">
        <h3>为什么没有投递？</h3>
        <Badge>{x.reconstructed ? "根据本机记录还原" : "投递前核验"}</Badge>
      </div>
      {[
        [
          t.ended,
          "原轮次" + (t.cause === "quota" ? "触发额度限制" : "网络中断"),
        ],
        [x.started, "同一会话已开始新轮次"],
        [j.updated, "本次安排未再投递"],
      ]
        .filter(([at]) => at)
        .map(([at, label]) => (
          <div className="step" key={label}>
            <i />
            <small>{date(at, true)}</small>
            <span>{label}</span>
          </div>
        ))}
      <small>
        {earlier > 0
          ? "新轮次比预定核验早 " +
            (earlier < 60 ? earlier + " 秒" : duration(earlier)) +
            "。"
          : ""}
        这表示会话有新进展，不代表任务完成。
      </small>
    </div>
  );
}
function Record({ j, back, keepSelection }) {
  const a = useApp(),
    t = j.target;
  return (
    <>
      <div className="detailScroll">
        <Back onClick={back} />
        <div className="row spread">
          <h2>{kind(j)}</h2>
          <JobBadge j={j} />
        </div>
        <Target t={t} />
        <div className={"notice " + displayTone(j)}>
          <strong>{j.errorReason || j.note || statusTitle(j.state)}</strong>
          {checking(j) && <p>只查询原投递，不会再发一条。</p>}
          {pending(j) && a.overview?.queue?.held && (
            <p>本机已暂停，恢复排班后才能核验。</p>
          )}
        </div>
        <Timeline j={j} />
        {(checking(j) || pending(j) || j.state === "paused" || j.turnId) && (
          <JobActions j={j} keepSelection={keepSelection} />
        )}
        {j.state === "skipped" && j.target.direct && (
          <div className="row wrap">
            <Button
              icon={CalendarClock}
              onClick={() =>
                a.go("plan", { target: t, query: t.id, replaceTargets: true })
              }
            >
              为此会话另排消息
            </Button>
            <small>不会自动重发</small>
          </div>
        )}
        <div className="divide" />
        {pending(j) && <KV label="下次核验">{date(j.due, true)}</KV>}
        {j.checkedQuotaAt && j.quotaWindows && (
          <KV label="最近额度核验">
            {date(j.checkedQuotaAt, true)} ·{" "}
            {j.quotaWindows
              .map((k) => (k === "short" ? "5 小时" : "每周"))
              .join("、") || "未取得有效读数"}
          </KV>
        )}
        {pending(j) && j.estimatedResetCheck > j.due && (
          <KV label="原预计核验">
            {date(j.estimatedResetCheck, true)} · 将提前复核
          </KV>
        )}
        {j.queuedAt && <KV label="消息入队">{date(j.queuedAt, true)}</KV>}
        {j.openRequestedAt && (
          <KV label={j.openFailed ? "打开失败" : "请求打开会话"}>
            {date(j.openRequestedAt, true)}
          </KV>
        )}
        {j.turnStartedAt && (
          <KV label="轮次启动">{date(j.turnStartedAt, true)}</KV>
        )}
        {j.activityAt && (
          <KV label="首次核实执行">{date(j.activityAt, true)}</KV>
        )}
        {j.checkAt && <KV label="下次核对启动">{date(j.checkAt, true)}</KV>}
        <KV label="最近更新">{date(j.updated, true)}</KV>
        {j.spread?.length > 0 && (
          <KV label="随机等待">
            {j.waitSeconds
              ? "已抽取 " + j.waitSeconds + " 秒 · " + date(j.waitUntil, true)
              : "核验通过后再等 " + j.spread.join("–") + " 秒"}
          </KV>
        )}
        {j.expires && (pending(j) || j.state === "paused") && (
          <KV label="最晚核验">{date(j.expires, true)}</KV>
        )}
        <KV label="原轮次线路">{channels(t)}</KV>
        <KV label="记录模型">{model(t) || "—"}</KV>
        {j.turnId && (
          <KV label="轮次 ID">
            <span className="id">{j.turnId}</span>
          </KV>
        )}
        {j.text && (
          <>
            <h3>
              {["skipped", "cancelled", "expired"].includes(j.state)
                ? "原定消息 · 未发送"
                : "消息内容"}
            </h3>
            <pre>{j.text}</pre>
          </>
        )}
      </div>
      <div className="footer">
        <Original t={t} />
        <Button
          icon={MessagesSquare}
          onClick={() => a.go("chat", { target: t })}
        >
          查看会话
        </Button>
      </div>
    </>
  );
}
export function Jobs() {
  const a = useApp(),
    all = a.live.jobs;
  const [key, pick] = useState(a.route.job),
    [filter, select] = useState(a.route.filter || "all"),
    [query, set] = useState("");
  const choices = [
    ["all", "全部", () => true],
    ...(filter === "observed"
      ? [["observed", "24h 有进展", (j) => j.activityAt > now() - 86400]]
      : []),
    ["due", "待执行", pending],
    ["review", "需核对", actionNeeded],
    ["receipt", "查回执", checking],
    ["done", "已结束", (j) => j.state === "completed"],
    [
      "skip",
      "未投递",
      (j) => ["skipped", "cancelled", "expired"].includes(j.state),
    ],
  ];
  const matches = all.filter((j) =>
    [
      jobTitle(j),
      j.note,
      statusTitle(displayState(j)),
      j.target.id,
      j.turnId,
      kind(j),
      states[j.state],
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const jobs = matches
    .filter(choices.find((k) => k[0] === filter)[2])
    .sort((x, y) =>
      pending(x) && pending(y)
        ? byDue(x, y)
        : pending(x)
          ? -1
          : pending(y)
            ? 1
            : byUpdate(x, y),
    );
  const j = jobs.find((x) => x.key === key) || jobs[0],
    refs = useRef();
  useEffect(() => {
    refs.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }, [key, query, filter]);
  return (
    <Split
      detail={!!key && !!j}
      list={
        <>
          <div className="masterTop">
            <SearchBox
              value={query}
              onChange={set}
              placeholder="搜索会话、状态或轮次 ID"
            />
            <Tabs
              list={choices.map(([k, label, test]) => [
                k,
                label,
                matches.filter(test).length,
              ])}
              value={filter}
              onChange={(k) => {
                select(k);
                pick(null);
              }}
              label="任务筛选"
            />
          </div>
          <div className="list" ref={refs}>
            {jobs.map((t) => (
              <JobLine
                key={t.key}
                j={t}
                active={t === j}
                onClick={() => pick(t.key)}
              />
            ))}
            {!jobs.length && <Empty>没有匹配的记录</Empty>}
          </div>
          <div className="masterFoot">
            <small>当前账号 · 保留最近 30 天的结果</small>
            <Button icon={Plus} onClick={() => a.go("plan")}>
              新建
            </Button>
          </div>
        </>
      }
    >
      {j ? (
        <Record
          key={j.key}
          j={j}
          back={() => pick(null)}
          keepSelection={() => {
            // After a manual pause/resume the selected job moves across filters.
            // Keep its controls in view so another job cannot silently take its place.
            if (filter === "due" || filter === "review") select("all");
            pick(j.key);
          }}
        />
      ) : (
        <Empty>选择任务查看投递和回执</Empty>
      )}
    </Split>
  );
}
const statusText = {
  running: "运行中",
  offline: "未连接",
  idle: "未启用",
  stale: "状态过期",
  error: "连接异常",
  paused: "已暂停",
};
function Processes({ info }) {
  const prev = useRef(null),
    [cpu, update] = useState({});
  const rows = [
    ["桌面窗口", info.host],
    ["工作台控制器", info.desktop],
    ["排班后台", info.queue?.workerInfo],
    ["会话服务", info.owner],
  ];
  useEffect(() => {
    const p = prev.current,
      values = {};
    for (const [, v] of rows)
      if (v && p && info.now > p.now) {
        const old = p.rows.find(
          ([, x]) => x?.pid === v.pid && x.born === v.born,
        )?.[1];
        if (old)
          values[v.pid] =
            Math.max(
              0,
              (100 * (v.cpu - old.cpu)) / ((info.now - p.now) * info.cores),
            ).toFixed(1) + "%";
      }
    prev.current = { now: info.now, rows };
    update(values);
  }, [info]);
  return (
    <div className="paper">
      <div className="row spread">
        <h2>进程与服务</h2>
        <Control />
      </div>
      <small>本机全部账号 · 仅在本页可见时更新进程读数</small>
      <div className="procs">
        <small>进程</small>
        <small>PID</small>
        <small>内存</small>
        <small>CPU</small>
        {rows.map(([title, v]) => (
          <div className="proc" key={title}>
            <strong>{title}</strong>
            <span>{v?.pid || "—"}</span>
            <span>{v?.mb != null ? v.mb + " MB" : "—"}</span>
            <span>{cpu[v?.pid] || "—"}</span>
          </div>
        ))}
      </div>
      <KV label="排班状态">
        {queueState(info.queue)[0]}
        {info.queue?.worker
          ? info.queue.dynamic
            ? " · 7.0 动态额度核验"
            : info.queue.wake
              ? " · 旧版后台，仅支持双窗口"
              : " · 旧版后台，尚未支持启动核对"
          : ""}
      </KV>
      <KV label="会话接口">
        127.0.0.1:18791 · {statusText[info.service] || "未知"}
      </KV>
      <KV label="代理接待">
        127.0.0.1:18792 · {statusText[info.agents] || info.agents || "未知"}
      </KV>
    </div>
  );
}
import { FeedCard } from "./subscriptionFeed";

export function Settings() {
  const a = useApp(),
    o = a.overview;
  return (
    <div className="scroll">
      <div className="settings stack">
        <BridgeGuide />
        <div className="paper stack">
          <h2>窗口与托盘</h2>
          {o && (
            <SwitchRow
              title="随 Bridge 插件启动"
              hint={a.bridge.info.state === "enabled"
                ? "Codex 加载插件后，ChatContinue 会在托盘待命。不会随 Windows 开机启动。"
                : "先安装并启用插件。Codex 加载它时，工作台会在托盘待命。"}
              value={o.follow}
              onChange={() =>
                a.confirm(
                  o.follow ? "关闭随插件启动？" : "随插件启动？",
                  <p>
                    {o.follow ? "关闭后，工作台不再随插件启动。" : "请先在本机启用 ChatContinue Bridge。"}
                    下次加载插件时生效，排班规则不变。
                  </p>,
                  "确认",
                  async () => {
                    await desk("control", {
                      action: o.follow ? "unfollow" : "follow",
                      confirmed: true,
                    });
                    return a.status;
                  },
                )
              }
            />
          )}
          <SwitchRow title="深色模式" value={a.dark} onChange={a.theme} />
          <SwitchRow
            title="减少动态效果"
            value={a.reduce}
            onChange={a.motion}
          />
          <small>
            点窗口关闭按钮会收进托盘。单击托盘图标恢复，右键可以直达指定页面。
          </small>
          <div className="row wrap">
            <Button onClick={() => host.postMessage("hide")}>收进托盘</Button>
            <Button onClick={a.quit}>退出工作台</Button>
          </div>
        </div>
        {o ? <Processes info={o} /> : <Load />}
        <div className="paper stack">
          <h2>订阅折算数据</h2>
          <FeedCard />
        </div>
        <div className="paper stack">
          <div className="row spread wrap">
            <h2>ChatContinue</h2>
            <small>8.9 RC5 · MIT</small>
          </div>
          <p>Ctrl + K 搜索会话　·　Ctrl + N 新建排班　·　Ctrl + Enter 发送</p>
          <small>
            续跑会向原会话发送一条新消息。入队后还要等 Codex 开始处理。轮次结束后，请回原会话核对结果。
          </small>
        </div>
      </div>
    </div>
  );
}
import { Switch as SwitchRow } from "./core";
