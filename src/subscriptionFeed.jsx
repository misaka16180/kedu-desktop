import { useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  CloudDownload,
  CloudOff,
  Database,
  ExternalLink,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  Unplug,
} from "lucide-react";
import {
  useApp,
  Button,
  desk,
  rpc,
  events,
  Tabs,
  date,
  now,
  Badge,
} from "./core";
import { applyOnline, coverageOnline } from "./benchmarks";
import { ReferenceLink } from "./benchmarkPanel";

// Prices stay in memory in the renderer. The desktop owns the protected
// cache, update clock and any credentials. Navigation never initiates a GET.
export function useSubscriptionFeed(ledger) {
  const [view, set] = useState({ ready: false, connected: false });
  const serial = useRef(-1);
  async function run(op, data = {}) {
    const state = await rpc("source", op, data);
    if (
      typeof state?.connected !== "boolean" ||
      !Number.isInteger(state.serial)
    )
      throw Error("暂时无法读取订阅来源。");
    if (state.serial >= serial.current) {
      const changed = applyOnline(state);
      serial.current = state.serial;
      set({ ...state, ready: true });
      if (changed) ledger.refreshPricing();
    }
    return state;
  }
  useEffect(() => {
    function load() {
      run("status").catch(() => {
        set((prev) => ({
          ...prev,
          ready: true,
          error: "未能读取本机缓存，请重试。",
        }));
      });
    }
    // The native host sends the window handle before its initial route
    // (also "hide" on tray launch). Never outrun that handshake.
    let started = false;
    function onChange(e) {
      if (!started && e.detail.navigation) {
        started = true;
        load();
      } else if (started && e.detail.sourceChanged) load();
    }
    events.addEventListener("host", onChange);
    return () => events.removeEventListener("host", onChange);
  }, []);
  return { view, run };
}
function nameOf(s) {
  return s.kind === "custom" ? s.host : "ModelDial";
}
function schedule(s) {
  return s.blocked ? "更新已暂停" : s.auto ? "每天更新" : "手动更新";
}
function open(a) {
  a.modal("订阅折算数据", <FeedDialog />, { custom: true });
}

export function FeedShortcut() {
  const a = useApp(),
    s = a.feed.view;
  if (!s.ready) return null;
  return (
    <button
      type="button"
      className={"jump feedShortcut" + (s.error ? " warnText" : "")}
      onClick={() => open(a)}
      data-help={
        s.connected
          ? nameOf(s) +
            " · " +
            s.document.asOf +
            " · " +
            (s.error ? "使用缓存" : schedule(s)) +
            "。管理订阅成本折算。"
          : "用 ModelDial 订阅实测估算成本和比较套餐。点击选择更新方式。"
      }
    >
      {s.error ? <CloudOff /> : <Database />}
      {s.error ? "检查数据源" : s.connected ? "折算来源" : "连接 ModelDial"}
    </button>
  );
}

function RefreshFeed({ compact = false }) {
  const a = useApp(),
    s = a.feed.view;
  const [tick, setTick] = useState(now());
  const seconds = Math.max(0, (s.retryAt || 0) - Math.max(now(), tick));
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(
      () => setTick(now()),
      (seconds > 90 ? Math.min(seconds - 60, 3600) : 1) * 1000 + 40,
    );
    return () => clearTimeout(timer);
  }, [seconds]);
  return (
    <Button
      write
      icon={RefreshCw}
      disabled={!!seconds}
      variant={compact ? "" : "primary"}
      title={
        seconds
          ? "下次可手动更新 " + date(s.retryAt, true)
          : "只更新当前来源。失败时保留上次成功的数据。"
      }
      onClick={async () => {
        const r = await a.feed.run("refresh");
        if (r.error) a.alert(r.error + " 仍使用上次成功的基准。");
        else {
          a.alert("");
          a.toast(
            r.document.asOf === s.document.asOf &&
              JSON.stringify(r.document) === JSON.stringify(s.document)
              ? "已检查，基准没有变化"
              : "已更新，用量和成本已重新计算",
          );
        }
      }}
    >
      {seconds
        ? seconds <= 90
          ? seconds + " 秒后可更新"
          : "稍后可更新"
        : "立即更新"}
    </Button>
  );
}
function Coverage({ s }) {
  const { count, used } = coverageOnline();
  return (
    <>
      {Object.keys(s.document.models).length} 个模型 · {count} 项
      {used !== count && " · " + (count - used) + " 项沿用本机设置"}
    </>
  );
}
export function FeedCard() {
  const a = useApp(),
    s = a.feed.view;
  if (!s.ready) return <small>正在读取本机折算设置…</small>;
  return (
    <div className="feedStrip">
      <span className={"feedMark" + (s.error ? " caution" : "")}>
        {s.error ? (
          <CloudOff />
        ) : s.connected ? (
          <Database />
        ) : (
          <CloudDownload />
        )}
      </span>
      <div className="feedText">
        <strong>
          {s.connected
            ? nameOf(s) + " · " + s.document.asOf
            : "用订阅实测对比不同套餐"}
          {s.connected && (
            <Badge tone={s.error ? "amber" : "green"}>
              {s.error ? "使用缓存" : schedule(s)}
            </Badge>
          )}
        </strong>
        <small>
          {s.error ||
            (s.connected ? (
              <>
                <Coverage s={s} /> · 上次检查 {date(s.checked)}
              </>
            ) : (
              "直接读取 ModelDial，自动重算本机记录。无需整理文件。"
            ))}
        </small>
      </div>
      <div className="row wrap feedButtons">
        {s.connected && <RefreshFeed compact />}
        <Button
          variant={s.connected ? "" : "primary"}
          icon={s.connected ? Settings2 : CloudDownload}
          onClick={() => open(a)}
        >
          {s.connected ? "管理来源" : "连接 ModelDial"}
        </Button>
      </div>
    </div>
  );
}
function FeedDialog() {
  const a = useApp(),
    s = a.feed.view;
  const [page, show] = useState(s.connected ? "manage" : "connect");
  const [kind, pick] = useState("modeldial");
  const [url, edit] = useState("");
  const key = useRef(null);
  const preview = !!window.previewOnly;
  const demo = preview && kind === "custom";
  const canSubmit = !demo && (kind === "modeldial" || !!url.trim());
  const manage = page === "manage" && s.connected;
  async function connect(auto) {
    const args = { kind, auto };
    if (kind === "custom") {
      args.url = url.trim();
      args.token = key.current?.value.trim() || "";
      if (key.current) key.current.value = "";
    }
    const r = await a.feed.run("connect", args);
    if (r.error) throw Error(r.error);
    a.dismiss();
    a.toast(
      (preview ? "演示 · " : "") +
        nameOf(r) +
        " 已读取 " +
        coverageOnline().count +
        " 项 · 已重新计算",
    );
  }
  if (page === "clear")
    return (
      <div className="stack">
        <h3>断开 {nameOf(s)} 并清除在线缓存？</h3>
        <p>
          停止后续更新，删除此来源的加密缓存和连接信息。手填值和导入文件保留，其他空项恢复本机校准。不会影响账号额度和排班。
        </p>
        <div className="row wrap feedBtns">
          <Button onClick={() => show("manage")}>取消</Button>
          <Button
            write
            icon={Trash2}
            variant="danger"
            onClick={async () => {
              await a.feed.run("clear");
              a.dismiss();
              a.toast("已断开并清除在线缓存");
            }}
          >
            确认断开
          </Button>
        </div>
      </div>
    );
  return (
    <div className="stack feedDialog">
      {preview && (
        <small className="fileStrip">
          离线演示仅用虚构数据模拟操作，不会联网。真实接口请在桌面版配置。
        </small>
      )}
      {manage ? (
        <>
          <div className="feedSummary">
            <div className="row wrap spread">
              <strong>{nameOf(s)}</strong>
              <Badge tone={s.error ? "amber" : "green"}>
                {s.error ? "使用缓存" : schedule(s)}
              </Badge>
            </div>
            <div className="row wrap spread">
              <small>基准日期</small>
              <b>{s.document.asOf}</b>
            </div>
            <div className="row wrap spread">
              <small>覆盖范围</small>
              <span>
                <Coverage s={s} />
              </span>
            </div>
            <div className="row wrap spread">
              <small>最近成功</small>
              <span>{date(s.good, true)}</span>
            </div>
            <div className="row wrap spread">
              <small>下次更新</small>
              <span>
                {s.nextAt
                  ? date(s.nextAt, true)
                  : s.blocked
                    ? "需先手动核验"
                    : "仅手动更新"}
              </span>
            </div>
          </div>
          {s.error && (
            <small role="status" className="warnText">
              {s.error} 当前仍按缓存估算。
            </small>
          )}
          <div className="row wrap">
            <RefreshFeed />
            <Button
              write
              icon={CalendarClock}
              disabled={s.blocked && !s.auto}
              onClick={async () => {
                const result = await a.feed.run("auto", { auto: !s.auto });
                a.toast(
                  result.auto
                    ? "已开启每天更新"
                    : "已改为手动更新，保留当前基准",
                );
              }}
            >
              {s.auto ? "改为手动更新" : "开启每天更新"}
            </Button>
          </div>
          <small>
            工作台或托盘运行时每天检查一次。退出后，错过的更新会在下次启动时检查一次。手填和导入值优先。
          </small>
          {s.kind === "modeldial" && (
            <div className="row wrap">
              <ReferenceLink />
              <LicenseLink />
            </div>
          )}
          <div className="row wrap feedDivider">
            <Button variant="ghost" icon={Unplug} onClick={() => show("clear")}>
              断开来源
            </Button>
            <span className="fill" />
            <Button
              onClick={() => {
                pick(s.kind);
                show("connect");
                a.alert("");
              }}
            >
              更换来源
            </Button>
            <Button onClick={a.close}>完成</Button>
          </div>
        </>
      ) : (
        <>
          <Tabs
            label="折算来源"
            value={kind}
            list={[
              ["modeldial", "ModelDial"],
              ["custom", "授权接口"],
            ]}
            onChange={(k) => {
              pick(k);
              a.alert("");
            }}
          />
          {kind === "modeldial" ? (
            <>
              <div className="feedIntro">
                <CloudDownload />
                <div>
                  <strong>从 ModelDial 读取订阅实测</strong>
                  <p>
                    用同一批 Codex 记录比较 Plus 和各档 Pro
                    的成本。额度和自动续跑仍以账号实际读数为准。
                  </p>
                </div>
              </div>
              <div className="row wrap">
                <ReferenceLink />
                <LicenseLink />
              </div>
              <small>
                直接读取公开订阅网页。页面改版时保留上次成功的数据。自动接入或商用前请确认相应授权。
              </small>
            </>
          ) : (
            <>
              <p>
                连接你有权使用的 HTTPS 接口。需要返回 kedu-benchmark-v1
                格式的美元周度或月度等值。
              </p>
              {!demo && (
                <>
                  <label className="feedField">
                    接口地址
                    <input
                      type="url"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={1024}
                      placeholder="https://example.org/benchmarks"
                      value={url}
                      onChange={(e) => edit(e.target.value)}
                    />
                  </label>
                  <label className="feedField">
                    访问密钥（可选）
                    <input
                      ref={key}
                      type="password"
                      maxLength={2048}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="只填写此接口签发的 Bearer 密钥"
                    />
                  </label>
                  <small>
                    仅发往上面填写的域名，拒绝重定向。密钥用 Windows
                    账户加密保存在本机。请勿填写 Codex 登录凭证。
                  </small>
                </>
              )}
            </>
          )}
          <div className="fileNotice">
            <ShieldCheck />
            <small>
              仅下载基准，不上传账号、会话或用量。每天更新只在工作台或托盘运行时执行。
              {s.connected ? "连接成功后才会替换旧来源。" : ""}
            </small>
          </div>
          <div className="row wrap feedBtns">
            {s.connected && (
              <Button
                variant="ghost"
                onClick={() => {
                  show("manage");
                  a.alert("");
                }}
              >
                返回
              </Button>
            )}
            <span className="fill" />
            <Button write disabled={!canSubmit} onClick={() => connect(false)}>
              只读取一次
            </Button>
            <Button
              write
              disabled={!canSubmit}
              variant="primary"
              icon={CalendarClock}
              onClick={() => connect(true)}
            >
              连接并每天更新
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
function LicenseLink() {
  const a = useApp();
  return (
    <Button
      variant="ghost"
      icon={ExternalLink}
      onClick={async () => {
        if (!(await desk("sourceLicense"))) a.toast("离线演示不会打开外部网站");
      }}
    >
      数据许可
    </Button>
  );
}
