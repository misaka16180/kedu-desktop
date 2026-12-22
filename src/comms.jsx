import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { BridgePrompt } from "./bridge";
import {
  Pin,
  MessagesSquare,
  Send,
  Paperclip,
  Link,
  Search,
  Plus,
  Copy,
  Check,
  CornerDownLeft,
  ArrowLeft,
  History,
  RefreshCw,
  Clock,
  ShieldCheck,
  Bot,
  Trash2,
  Inbox,
  Mail,
  ChevronRight,
  Radio,
  CalendarClock,
  ArrowDown,
  SquarePen,
  FileText,
  RotateCcw,
  X,
  Unplug,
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
  Hint,
  Empty,
  Load,
  ErrorBox,
  Switch,
  useApp,
  useLoad,
  desk,
  states,
  tone,
  now,
  time,
  date,
  Refresh,
} from "./core";

const scopeNames = {
  send: "仅投递",
  reply: "投递与回执",
  history: "投递、回执与历史",
};
const childStatus = {
  waiting: "待领取",
  claimed: "处理中",
  completed: "已答复",
  cancelled: "已撤回",
  expired: "已过期",
  failed: "失败",
  handoff: "转交中",
  queued: "已入队",
  seen: "已接收",
  created: "已创建",
  unknown: "未核实",
  noSpawn: "未创建",
  working: "处理中",
  verifying: "待核验",
  unavailable: "不可用",
  ambiguous: "无法唯一确认",
};
function Directory({ current, pick, pins = [], epoch = 0, small = false }) {
  const a = useApp(),
    [query, set] = useState(""),
    [key, queryKey] = useState(""),
    seq = useRef(0);
  const {
    value,
    set: rows,
    busy,
    error,
    reload,
  } = useLoad(
    () => desk("list", { query: key }),
    [key, a.refreshKey, epoch],
    true,
  );
  useEffect(() => {
    const t = setTimeout(() => queryKey(query.trim()), 240);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => {
    seq.current++;
  }, [key, a.refreshKey, epoch]);
  const list = [...(value?.items || [])].sort(
    (x, y) => Number(pins.includes(y.id)) - Number(pins.includes(x.id)),
  );
  return (
    <div className={"directory " + (small ? "smallDir" : "")}>
      <div className="masterTop">
        <SearchBox
          value={query}
          onChange={set}
          onSearch={() => queryKey(query.trim())}
          placeholder="搜索会话、ID 或链接"
        />
      </div>
      <div className="list">
        <ErrorBox message={error} retry={reload} />
        {busy ? (
          <Load />
        ) : (
          list.map((t) => (
            <Entry
              key={t.id}
              active={t.id === current?.id}
              title={t.name}
              icon={pins.includes(t.id) ? Pin : null}
              sub={date(t.time) + " · " + t.id.slice(-8)}
              tooltip={t.name + "\n" + t.id}
              onClick={() => pick(t)}
            />
          ))
        )}
        {!busy && !error && !list.length && <Empty>没有匹配的主会话</Empty>}
        {value?.cursor && (
          <Button
            variant="link"
            onClick={async () => {
              const n = seq.current;
              const next = await desk("list", {
                query: key,
                cursor: value.cursor,
              });
              if (n === seq.current)
                rows({ ...next, items: [...value.items, ...next.items] });
            }}
          >
            加载更多
          </Button>
        )}
      </div>
    </div>
  );
}
function Transcript({ rows }) {
  return rows.map((m, i) => (
    <div
      className={"event " + (m.type === "userMessage" ? "mine" : "")}
      key={m.id || i}
    >
      <small>
        {{
          userMessage: "你",
          agentMessage: "Codex",
          queued: "排队中",
          commandExecution: "命令执行",
          fileChange: "文件变更",
          reasoning: "推理事件",
        }[m.type] || m.type}
        {m.time ? " · " + time(m.time / 1000) : ""}
      </small>
      <div className="bubble">
        {m.text}
        {m.parts?.map((x, i) =>
          x.media && x.type === "image" ? (
            <img key={i} src={x.media} alt="消息图片" />
          ) : x.media && x.type === "audio" ? (
            <audio key={i} controls src={x.media} />
          ) : (
            <div key={i}>{x.text || x.name || x.path || x.type}</div>
          ),
        )}
        {m.meta && (
          <small>
            {Object.entries(m.meta)
              .map(([k, v]) => k + ": " + v)
              .join(" · ")}
          </small>
        )}
      </div>
    </div>
  ));
}
function Attach({ onAdd }) {
  const a = useApp(),
    [type, T] = useState("localImage"),
    [value, V] = useState(""),
    [name, N] = useState("");
  const named = ["skill", "mention"].includes(type),
    url = ["image", "audio"].includes(type);
  return (
    <>
      <Field label="类型">
        <Select
          value={type}
          onChange={T}
          options={{
            localImage: "会话目录内图片",
            localAudio: "会话目录内音频",
            skill: "技能",
            mention: "提及",
            image: "远程图片",
            audio: "远程音频",
          }}
        />
      </Field>
      <Field label={url ? "HTTPS 地址" : "路径"}>
        <input value={value} onChange={(e) => V(e.target.value)} />
      </Field>
      {named && (
        <Field label="名称">
          <input value={name} onChange={(e) => N(e.target.value)} />
        </Field>
      )}
      <div className="footer">
        <Button onClick={a.close}>取消</Button>
        <Button
          variant="primary"
          disabled={!value.trim() || (named && !name.trim())}
          onClick={() => {
            onAdd({
              type,
              [url ? "url" : "path"]: value.trim(),
              ...(named && { name }),
            });
            a.close();
          }}
        >
          插入引用
        </Button>
      </div>
    </>
  );
}
function Room({ t, back, pinned, pin }) {
  const a = useApp(),
    id = t.id;
  if (!a.buffers.has(id)) a.buffers.set(id, { text: "", parts: [] });
  const d = a.buffers.get(id),
    [, render] = useState(0),
    update = (o) => {
      Object.assign(d, o);
      render((v) => v + 1);
    };
  const [kind, K] = useState("chat"),
    [auto, sync] = useState(false),
    [older, page] = useState(null);
  const feed = useRef(),
    scroll = useRef("end");
  const report = useLoad(async () => {
    const v = await desk("history", { id });
    if (v.thread.id !== id) throw Error("会话已变化");
    return v;
  }, [id, a.refreshKey]);
  const data = older || report.value;
  useEffect(() => {
    page(null);
  }, [a.refreshKey]);
  const rows = !data
    ? []
    : kind === "queue"
      ? data.pending
      : data.items.filter(
          (m) =>
            kind === "all" || ["userMessage", "agentMessage"].includes(m.type),
        );
  useLayoutEffect(() => {
    const f = feed.current;
    if (!f || !data) return;
    if (scroll.current === "end") f.scrollTop = f.scrollHeight;
    else if (typeof scroll.current === "number")
      f.scrollTop = f.scrollHeight - scroll.current;
    scroll.current = null;
  }, [data, kind]);
  async function reload() {
    const f = feed.current;
    if (f && f.scrollHeight - f.scrollTop - f.clientHeight < 60)
      scroll.current = "end";
    page(null);
    return report.reload();
  }
  const delay = useRef(5);
  useEffect(() => {
    if (
      !auto ||
      a.hidden ||
      a.dialog ||
      a.lock ||
      report.error ||
      older ||
      report.busy ||
      !data
    )
      return;
    const timer = setTimeout(async () => {
      if (document.hidden) return;
      const v = await reload();
      delay.current =
        JSON.stringify(v) === JSON.stringify(data)
          ? Math.min(60, delay.current * 2)
          : 5;
    }, delay.current * 1000);
    return () => clearTimeout(timer);
  }, [
    auto,
    a.hidden,
    !!a.dialog,
    a.lock,
    older,
    report.busy,
    report.error,
    data,
  ]);
  const file = useRef(),
    sendBtn = useRef(),
    [reading, read] = useState(false);
  function add(part, name) {
    update({
      parts: [
        ...d.parts,
        { part, label: name || part.name || part.path || part.type },
      ],
    });
  }
  async function attach(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = "";
    if (f.size > 6 * 1024 ** 2) return a.alert("单个附件请控制在 6 MiB 以内。");
    const r = new FileReader();
    read(true);
    r.onload = () =>
      add(
        { type: f.type.startsWith("image") ? "image" : "audio", url: r.result },
        f.name,
      );
    r.onloadend = () => read(false);
    r.onerror = () => a.alert("未能读取附件");
    r.readAsDataURL(f);
  }
  async function send() {
    const parts = d.parts.map((o) => o.part);
    if (d.text.trim()) parts.push({ type: "text", text: d.text });
    const requestId = crypto.randomUUID(),
      payload = { id, input: parts, requestId };
    if (new Blob([JSON.stringify(payload)]).size > 12582912)
      throw Error("消息超过 12 MiB，请减少附件。");
    try {
      const r = await desk("send", payload);
      update({
        text: "",
        parts: [],
        receipt: { requestId, ...r },
        unknown: false,
      });
      scroll.current = "end";
      K("queue");
      await reload();
    } catch (e) {
      if (!e.code || e.code >= 500)
        update({
          unknown: true,
          receipt: { status: "unconfirmed", requestId },
        });
      throw e;
    }
  }
  async function receipt() {
    const r = await desk("delivery", { id, requestId: d.receipt.requestId });
    update({
      receipt: { ...d.receipt, ...r },
      ...(d.unknown && r.status !== "unconfirmed"
        ? { unknown: false, text: "", parts: [] }
        : {}),
    });
    if (r.status !== "queued") K("chat");
    scroll.current = "end";
    await reload();
  }
  return (
    <>
      <div className="roomHead">
        <Back onClick={back} />
        <div className="row spread">
          <strong className="trim" data-help={t.name + "\n" + id}>
            {t.name}
          </strong>
          <div className="row">
            <Button
              icon={Pin}
              variant={pinned ? "active" : "ghost"}
              title={pinned ? "取消置顶" : "置顶会话"}
              onClick={pin}
            />
            <Button
              title="给此会话排班"
              variant="ghost"
              icon={CalendarClock}
              onClick={() =>
                a.go("plan", { target: { ...t, direct: true }, query: id })
              }
            />
            <Button
              title="管理子代理"
              icon={Bot}
              onClick={() => a.go("agents", { target: t })}
            >
              子代理
            </Button>
          </div>
        </div>
        <div className="row spread wrap">
          <Tabs
            label="消息类别"
            list={[
              ["chat", "对话"],
              ["all", "事件"],
              ["queue", "队列", data?.pending.length],
            ]}
            value={kind}
            onChange={(v) => {
              scroll.current = "end";
              K(v);
            }}
          />
          <div className="row">
            <label className="row">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => {
                  sync(e.target.checked);
                  if (e.target.checked) reload();
                }}
              />
              自动更新
            </label>
            <Refresh busy={report.busy} onClick={reload} />
          </div>
        </div>
      </div>
      <ErrorBox message={report.error} retry={reload} />
      <div ref={feed} className="feed">
        {!data && report.busy ? <Load /> : null}
        {data?.older && kind !== "queue" && (
          <Button
            variant="link"
            disabled={report.busy}
            onClick={async () => {
              sync(false);
              const v = await desk("history", { id, cursor: data.older });
              scroll.current =
                feed.current.scrollHeight - feed.current.scrollTop;
              page({
                ...data,
                older: v.older,
                items: [...v.items, ...data.items],
              });
            }}
          >
            更早的记录
          </Button>
        )}
        <Transcript rows={rows} />
        {data && !rows.length && (
          <Empty>
            {kind === "queue" ? "当前没有排队消息" : "没有可显示的记录"}
          </Empty>
        )}
      </div>
      <div className="composeBox">
        {d.receipt && (
          <div className="row wrap">
            <Badge tone={tone(d.receipt.status)}>
              {states[d.receipt.status] || "待核验"}
            </Badge>
            <small className="trim grow" data-clipped={d.receipt.requestId}>
              {d.receipt.errorReason || d.receipt.requestId.slice(-8)}
            </small>
            <Button variant="link" write onClick={receipt}>
              查回执
            </Button>
            {d.unknown && (
              <Button
                variant="link"
                onClick={() =>
                  a.confirm(
                    "解除发送锁定？",
                    <p>
                      只有确认原消息没有送达才应重新发送。请先检查队列、历史与原会话。
                    </p>,
                    "我已核对",
                    () => {
                      update({ unknown: false });
                    },
                  )
                }
              >
                已人工核对
              </Button>
            )}
          </div>
        )}
        {!!d.parts.length && (
          <div className="row wrap parts">
            {d.parts.map((o, i) => (
              <Button
                key={i}
                disabled={d.unknown}
                className="chip"
                onClick={() =>
                  update({ parts: d.parts.filter((_, n) => n !== i) })
                }
              >
                <span className="trim">{o.label}</span>
                <X />
              </Button>
            ))}
          </div>
        )}
        <textarea
          rows={2}
          maxLength={32000}
          disabled={d.unknown}
          value={d.text}
          onChange={(e) => update({ text: e.target.value })}
          onKeyDown={(e) => {
            if (e.ctrlKey && e.key === "Enter")
              sendBtn.current?.querySelector("button")?.click();
          }}
          placeholder={
            d.unknown
              ? "投递结果未知，请先查原回执"
              : "写给此会话，Ctrl + Enter 发送"
          }
        />
        <div className="row">
          <input
            ref={file}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp,image/gif,audio/*"
            onChange={attach}
          />
          <Button
            icon={Paperclip}
            disabled={d.unknown}
            busy={reading}
            variant="ghost"
            onClick={() => file.current.click()}
          >
            附件
          </Button>
          <Button
            icon={Link}
            variant="ghost"
            disabled={d.unknown}
            onClick={() =>
              a.modal("添加引用", <Attach onAdd={add} />, { custom: true })
            }
          >
            引用
          </Button>
          <span className="grow" />
          <div ref={sendBtn}>
            <Button
              write
              icon={Send}
              disabled={
                !data ||
                !!report.error ||
                d.unknown ||
                reading ||
                (!d.text.trim() && !d.parts.length)
              }
              variant="primary"
              onClick={send}
            >
              发送
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
export function Chat() {
  const a = useApp(),
    [t, T] = useState(a.route.target);
  const state = useLoad(() => desk("state"), [a.refreshKey]),
    pins = state.value?.pins || [];
  return (
    <Split
      cls="chatSplit"
      detail={!!t}
      list={<Directory current={t} pins={pins} pick={T} />}
    >
      {t ? (
        <Room
          key={t.id}
          t={t}
          pinned={pins.includes(t.id)}
          pin={async () =>
            state.set({ ...state.value, pins: await desk("pin", { id: t.id }) })
          }
          back={() => T(null)}
        />
      ) : (
        <Empty>选择已有主会话查看消息</Empty>
      )}
    </Split>
  );
}

function Mailbox({ parent, node }) {
  const a = useApp(),
    ref = { id: parent.id, child: node.id, cwd: parent.cwd };
  const r = useLoad(() => desk("dmView", ref), []),
    d = r.value;
  const [msg, set] = useState(""),
    [notify, change] = useState(false),
    req = useRef(null);
  async function act(op, props) {
    const result = await desk(op, { ...ref, ...props });
    r.set(result);
  }
  return (
    <>
      <div className="row spread">
        <Badge tone={d?.listening ? "green" : ""}>
          {d?.listening ? "正在取信" : "未确认正在取信"}
        </Badge>
        <Refresh busy={r.busy} onClick={r.reload} />
      </div>
      <ErrorBox message={r.error} retry={r.reload} />
      <div className="mailItems">
        {[...(d?.items || [])].reverse().map((j) => (
          <div key={j.requestId} className="record">
            <div className="row spread">
              <small>
                {date(j.ts)} · {childStatus[j.status] || j.status}
              </small>
              {j.status === "waiting" && (
                <Button
                  variant="link"
                  write
                  onClick={() => act("dmCancel", { requestId: j.requestId })}
                >
                  撤回
                </Button>
              )}
            </div>
            <p>{j.text}</p>
            {j.answer && <pre>{j.answer}</pre>}
          </div>
        ))}
      </div>
      {d?.items.some((j) => j.status === "waiting") && (
        <Button write onClick={() => act("dmNudge", { confirm: true })}>
          提醒主会话取信（可能消耗额度）
        </Button>
      )}
      <textarea
        placeholder="给直属子代理留言"
        maxLength={4000}
        value={msg}
        onChange={(e) => {
          set(e.target.value);
          req.current = null;
        }}
      />
      <Switch
        value={notify}
        onChange={change}
        title="同时提醒主会话安排取信"
        hint="送进信箱不代表子代理已唤醒。提醒会向主会话投递消息。"
      />
      <div className="footer">
        <Button disabled={a.lock} onClick={a.close}>
          关闭
        </Button>
        <Button
          variant="primary"
          disabled={!d || !msg.trim()}
          write
          onClick={async () => {
            req.current ??= crypto.randomUUID();
            await act("dmSend", { requestId: req.current, text: msg, notify });
            set("");
            req.current = null;
          }}
        >
          投递到信箱
        </Button>
      </div>
    </>
  );
}
function CreateAgent({ parent, defaults, prev, reload }) {
  const a = useApp(),
    [role, R] = useState("desk"),
    [job, J] = useState(defaults.policy),
    [listen, L] = useState(true);
  const [preview, P] = useState(null);
  return (
    <>
      <Target t={parent} />
      {prev && (
        <div className="notice amber">
          上次创建：{childStatus[prev.state] || prev.state}
          。再次提交会请求新的子代理。
        </div>
      )}
      {preview ? (
        <>
          <pre>{preview.prompt}</pre>
          <small>
            会向此主会话发送以上请求，实际创建结果需要在提交后核对。
          </small>
        </>
      ) : (
        <>
          <Field label="工作方式">
            <Select
              value={role}
              options={{ desk: "消息接待", task: "执行任务" }}
              onChange={(v) => {
                R(v);
                J(v === "desk" ? defaults.policy : "");
              }}
            />
          </Field>
          <Field label="规则或任务">
            <textarea
              maxLength={1600}
              rows={5}
              value={job}
              onChange={(e) => J(e.target.value)}
            />
          </Field>
          {role === "desk" && (
            <Switch
              title="创建后短时等候第一条消息"
              value={listen}
              onChange={L}
            />
          )}
        </>
      )}
      <div className="footer">
        <Button
          disabled={a.lock}
          onClick={() => (preview ? P(null) : a.close())}
        >
          {preview ? "修改" : "取消"}
        </Button>
        {preview ? (
          <Button
            write
            variant="primary"
            onClick={async () => {
              const r = await desk("childRequest", {
                ...preview,
                confirm: true,
              });
              a.dismiss();
              a.toast("创建请求：" + (childStatus[r.state] || r.state));
              await reload();
            }}
          >
            确认请求创建
          </Button>
        ) : (
          <Button
            variant="primary"
            write
            disabled={!job.trim()}
            onClick={async () => {
              const data = {
                id: parent.id,
                cwd: parent.cwd,
                previous: prev?.requestId || null,
                again: !!prev,
                requestId: crypto.randomUUID(),
                role,
                job: job.trim(),
                listen: role === "desk" && listen,
              };
              P({ ...data, prompt: (await desk("childPreview", data)).prompt });
            }}
          >
            预览请求
          </Button>
        )}
      </div>
    </>
  );
}
function RouteForm({ parent, node, route, defaults, done }) {
  const a = useApp(),
    [v, V] = useState({
      id: parent.id,
      child: node?.id,
      alias: route?.alias || "",
      mode: node ? "native" : "rules",
      notify: route?.notify || false,
      timeout: route?.timeout || 0,
      policy: route?.policy || defaults.policy,
      rules: route?.rules || defaults.rules,
    });
  const [sample, Q] = useState("ping"),
    [result, S] = useState("");
  const patch = (x) => {
    V({ ...v, ...x });
    S("");
  };
  return (
    <>
      <Target t={node || parent} />
      <Field label="入口别名">
        <input
          value={v.alias}
          placeholder="例如 studio-help"
          disabled={!!route}
          onChange={(e) => patch({ alias: e.target.value })}
        />
      </Field>
      <Field label="短句规则" hint="每行：短句 | 同义句 => 回复">
        <textarea
          rows={3}
          value={v.rules}
          onChange={(e) => patch({ rules: e.target.value })}
        />
      </Field>
      {node ? (
        <>
          <Field label="子代理判断规则">
            <textarea
              value={v.policy}
              onChange={(e) => patch({ policy: e.target.value })}
            />
          </Field>
          <Field label="无人接收时">
            <Select
              value={v.timeout}
              options={{
                0: "不自动转交",
                30: "30 秒后交主会话",
                120: "2 分钟后交主会话",
                600: "10 分钟后交主会话",
              }}
              onChange={(n) => patch({ timeout: +n })}
            />
          </Field>
          <Switch
            title="有来信时提醒主会话"
            hint={
              route?.enabled ? "先停用入口才能更改此项。" : "可能消耗额度。"
            }
            disabled={route?.enabled}
            value={v.notify}
            onChange={(notify) => patch({ notify })}
          />
        </>
      ) : (
        <small>本机短句直接回复。未匹配的消息会转交主会话。</small>
      )}
      <div className="row">
        <input
          value={sample}
          placeholder="试一条短句"
          onChange={(e) => {
            Q(e.target.value);
            S("");
          }}
        />
        <Button
          onClick={async () =>
            S((await desk("simulate", { ...v, text: sample })).message)
          }
        >
          本机试算
        </Button>
      </div>
      {result && <div className="notice blue">未投递 · {result}</div>}
      <small>
        {route ? "保存后规则立即生效。" : "保存为停用状态，需另行开启。"}
      </small>
      <div className="footer">
        <Button disabled={a.lock} onClick={a.close}>
          取消
        </Button>
        <Button
          variant="primary"
          write
          disabled={!v.alias.trim()}
          onClick={async () => {
            await desk(route ? "routeEdit" : "routeCreate", {
              ...v,
              alias: v.alias.trim(),
            });
            a.dismiss();
            await done();
          }}
        >
          保存入口
        </Button>
      </div>
    </>
  );
}
function Team({ current, defaults, back, reload }) {
  const a = useApp(),
    id = current.id;
  const r = useLoad(async () => {
    const tree = await desk("tree", { id });
    return { ...tree, prev: (await desk("childRequestInfo", { id })).latest };
  }, [a.refreshKey]);
  const d = r.value;
  if (!d)
    return (
      <>
        <Back onClick={back} />
        {r.error ? <ErrorBox message={r.error} retry={r.reload} /> : <Load />}
      </>
    );
  const { parent, prev } = d;
  const route = (node) =>
    a.modal(
      "接待设置",
      <RouteForm
        parent={parent}
        node={node}
        defaults={defaults}
        done={() => setTimeout(() => a.go("access", { tab: "agent" }), 0)}
      />,
      { custom: true },
    );
  return (
    <div className="detailScroll">
      <Back onClick={back} />
      <Target t={parent} />
      <div className="row wrap">
        <Button
          icon={Plus}
          variant="primary"
          onClick={() =>
            a.modal(
              "由主会话创建子代理",
              <CreateAgent
                parent={parent}
                defaults={defaults}
                prev={prev}
                reload={r.reload}
              />,
              { custom: true },
            )
          }
        >
          创建子代理
        </Button>
        <Button onClick={() => route(null)}>添加短句接待</Button>
      </div>
      {prev && (
        <div className="notice blue row spread wrap">
          <span>上次请求 · {childStatus[prev.state] || prev.state}</span>
          <Button
            write
            onClick={async () => {
              const x = await desk("childRequestStatus", {
                id,
                requestId: prev.requestId,
              });
              r.set({ ...d, prev: x });
              if (x.state === "created") await r.reload();
            }}
          >
            核对创建结果
          </Button>
        </div>
      )}
      <ErrorBox message={r.error} retry={r.reload} />
      <div className="row spread">
        <h3>子代理 · {d.nodes.length}</h3>
        <Refresh busy={r.busy} onClick={r.reload} />
      </div>
      {d.nodes.map((n) => (
        <div key={n.id} className="record">
          <div className="row wrap">
            <Bot />
            <b>{n.name}</b>
            <Badge>{n.depth === 1 ? "直属" : "第 " + n.depth + " 层"}</Badge>
          </div>
          <small>
            {n.role} · {n.id}
          </small>
          <div className="row wrap">
            {n.depth === 1 && (
              <Button
                icon={Mail}
                onClick={() =>
                  a.modal(
                    n.name + " · 信箱",
                    <Mailbox parent={parent} node={n} />,
                    { custom: true },
                  )
                }
              >
                发消息
              </Button>
            )}
            <Button
              icon={History}
              onClick={async () => {
                const res = await desk("childHistory", { id, child: n.id });
                if (!a.dialog)
                  a.modal(
                    n.name + " · 最近记录",
                    res.items.length ? (
                      <Transcript rows={res.items} />
                    ) : (
                      <Empty>暂无消息</Empty>
                    ),
                  );
              }}
            >
              历史
            </Button>
            {n.depth === 1 && (
              <Button onClick={() => route(n)}>添加接待</Button>
            )}
          </div>
        </div>
      ))}
      {!d.nodes.length && <Empty>此会话还没有子代理</Empty>}
      {d.more && <small>只显示已核实的部分子代理。</small>}
    </div>
  );
}
export function Agents() {
  const a = useApp(),
    [t, T] = useState(a.route.target);
  const r = useLoad(() => desk("agents"), [a.refreshKey]);
  return (
    <Split
      detail={!!t}
      list={
        <>
          <Directory current={t} pick={T} />
          <div className="masterFoot">
            <Button variant="link" onClick={() => a.go("settings", { bridge: true })}>Bridge · {a.bridge.label}</Button>
            <Button onClick={() => a.go("access", { tab: "agent" })}>
              接待入口 · {r.value?.routes.length ?? "—"}
            </Button>
          </div>
        </>
      }
    >
      {r.error ? (
        <ErrorBox message={r.error} retry={r.reload} />
      ) : !r.value ? (
        <Load />
      ) : t ? (
        <Team
          key={t.id}
          current={t}
          back={() => T(null)}
          defaults={r.value.defaults}
        />
      ) : (
        <Empty action={<BridgePrompt />}>选择主会话，查看或创建直属子代理</Empty>
      )}
    </Split>
  );
}
function Bind({ done, enabled }) {
  const a = useApp(),
    [t, T] = useState(null),
    [alias, A] = useState(""),
    [scope, S] = useState("reply");
  return (
    <>
      <Directory current={t} pick={T} small />
      {t && <Target t={t} />}
      <div className="two">
        <Field label="入口别名">
          <input
            value={alias}
            onChange={(e) => A(e.target.value)}
            placeholder="小写字母开头"
          />
        </Field>
        <Field label="授权范围">
          <Select options={scopeNames} value={scope} onChange={S} />
        </Field>
      </div>
      <small>
        {enabled ? "保存后这个入口会立即开放。" : "保存后仍须开启本机接入。"}
        {scope === "history" ? "该权限允许读取历史消息。" : "不开放历史记录。"}
      </small>
      <div className="footer">
        <Button disabled={a.lock} onClick={a.close}>
          取消
        </Button>
        <Button
          variant="primary"
          write
          disabled={!alias.trim() || !t}
          onClick={async () => {
            await desk("bind", { id: t.id, alias: alias.trim(), scope });
            a.dismiss();
            await done();
          }}
        >
          确认绑定
        </Button>
      </div>
    </>
  );
}
function Address({ t, agent = false }) {
  const a = useApp(),
    url =
      "http://127.0.0.1:" +
      (agent ? "18792/v1/agents/" : "18791/v1/targets/") +
      t.alias +
      "/messages";
  return (
    <Button
      icon={Copy}
      title={url}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          a.toast("已复制地址，不含密钥");
        } catch {
          a.modal("本机投递地址", <pre>{url}</pre>);
        }
      }}
    >
      复制地址
    </Button>
  );
}
export function Access() {
  const a = useApp(),
    [tab, T] = useState(a.route.tab || "main");
  const r = useLoad(() => desk("state"), [a.refreshKey]);
  const g = useLoad(
    () => (tab === "main" ? Promise.resolve(null) : desk("agents")),
    [a.refreshKey, tab],
  );
  const d = r.value,
    b = g.value;
  function confirm(title, text, op, args, danger = false) {
    a.confirm(
      title + "？",
      <>
        <b>{args.alias || "本机所有已绑定主会话"}</b>
        <p>{text}</p>
      </>,
      "确认",
      async () => {
        await desk(op, args);
        return async () => {
          await r.reload();
          if (tab !== "main") await g.reload();
        };
      },
      danger,
    );
  }
  return (
    <div className="scroll">
      <div className="settings stack wideSettings">
        <Tabs
          list={[
            ["main", "主会话"],
            ["agent", "代理接待"],
            ["records", "接待记录"],
          ]}
          label="本机接口"
          value={tab}
          onChange={T}
        />
        <ErrorBox message={r.error} retry={r.reload} />
        <ErrorBox message={g.error} retry={g.reload} />
        {(tab === "main" ? r.busy : g.busy) && <Load />}
        {tab === "main" && d && (
          <>
            <div className="paper stack">
              <div className="row spread wrap">
                <h2>主会话接口 · 18791</h2>
                <Badge tone={d.running ? "green" : ""}>
                  {d.running ? "运行中" : d.enabled ? "等待连接" : "未启用"}
                </Badge>
              </div>
              <small>{d.status}</small>
              <div className="row wrap">
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() =>
                    a.modal(
                      "绑定已有主会话",
                      <Bind done={r.reload} enabled={d.enabled} />,
                      { custom: true },
                    )
                  }
                >
                  绑定会话
                </Button>
                <Button
                  disabled={!d.enabled && !d.targets.length}
                  onClick={() =>
                    confirm(
                      d.enabled ? "停止接入" : "开启接入",
                      d.enabled
                        ? "会更换所有主会话接口密钥，原密钥失效。"
                        : "允许已授权的本机程序投递到绑定会话。",
                      "switch",
                      { enabled: !d.enabled },
                      d.enabled,
                    )
                  }
                >
                  {d.enabled ? "停止接入" : "开启接入"}
                </Button>
              </div>
            </div>
            {d.targets.map((t) => {
              const ref = { id: t.id, alias: t.alias };
              return (
                <div key={t.alias} className="paper stack">
                  <div className="row spread">
                    <h2>{t.alias}</h2>
                    <Badge>{scopeNames[t.scope]}</Badge>
                  </div>
                  <Target t={t} />
                  <div className="row wrap">
                    <Address t={t} />
                    {d.enabled && t.scope === "history" && (
                      <Button onClick={() => desk("web", ref)}>
                        打开接入网页
                      </Button>
                    )}
                    <Button
                      onClick={() =>
                        confirm(
                          "更换密钥",
                          "原有接入程序需要重新授权。",
                          "rotate",
                          ref,
                          true,
                        )
                      }
                    >
                      更换密钥
                    </Button>
                    <Button
                      variant="negative ghost"
                      onClick={() =>
                        confirm(
                          "解除绑定",
                          "原密钥及投递权限会失效。",
                          "remove",
                          ref,
                          true,
                        )
                      }
                    >
                      解除绑定
                    </Button>
                  </div>
                </div>
              );
            })}
            <small>
              接口只监听本机。复制地址不会复制授权密钥。绑定和接口开关相互独立。
            </small>
          </>
        )}
        {tab === "agent" && b && (
          <>
            <div className="row spread">
              <h2>代理接待 · 18792</h2>
              <Button onClick={() => a.go("agents")} icon={Plus}>
                添加接待
              </Button>
            </div>
            {b.routes.map((t) => {
              const ref = { id: t.parent.id, alias: t.alias };
              return (
                <div className="paper stack" key={t.alias}>
                  <div className="row spread">
                    <h2>{t.alias}</h2>
                    <Badge tone={t.enabled ? "green" : ""}>
                      {t.enabled ? "已启用" : "未启用"}
                    </Badge>
                  </div>
                  <Target t={t.child || t.parent} />
                  <small>
                    {t.child
                      ? "直属子代理判断 · 主会话 " + t.parent.name
                      : "本机规则 · 未命中时转给主会话"}
                  </small>
                  <div className="row wrap">
                    <Address t={t} agent />
                    <Button
                      onClick={() =>
                        a.modal(
                          "接待设置",
                          <RouteForm
                            route={t}
                            parent={t.parent}
                            node={t.child}
                            defaults={b.defaults}
                            done={g.reload}
                          />,
                          { custom: true },
                        )
                      }
                    >
                      规则与试算
                    </Button>
                    <Button
                      onClick={() =>
                        confirm(
                          t.enabled ? "停用接待" : "启用接待",
                          t.enabled
                            ? "撤销入口密钥，并清除此入口的待办和回执。"
                            : "允许持有密钥的本机程序向此入口投递。",
                          "routeSwitch",
                          { ...ref, enabled: !t.enabled, confirm: true },
                          t.enabled,
                        )
                      }
                    >
                      {t.enabled ? "停用" : "启用"}
                    </Button>
                    <Button
                      variant="negative ghost"
                      onClick={() =>
                        confirm(
                          "删除入口",
                          "删除入口及关联回执和待办。",
                          "routeRemove",
                          ref,
                          true,
                        )
                      }
                    >
                      删除
                    </Button>
                  </div>
                </div>
              );
            })}
            {!b.routes.length && <Empty>尚未创建接待入口</Empty>}
          </>
        )}
        {tab === "records" && b && (
          <div className="paper stack">
            <h2>最近接待</h2>
            {b.jobs.map((j) => (
              <div className="record" key={j.alias + j.requestId}>
                <div className="row spread">
                  <b>
                    {j.alias} · {date(j.ts)}
                  </b>
                  <Badge>{childStatus[j.status] || j.status}</Badge>
                </div>
                <p>{j.question}</p>
                <small>{j.reply || j.reason}</small>
                <small className="id">{j.requestId}</small>
              </div>
            ))}
            {!b.jobs.length && <Empty>还没有接待记录</Empty>}
          </div>
        )}
      </div>
    </div>
  );
}
