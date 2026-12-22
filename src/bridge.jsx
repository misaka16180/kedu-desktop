import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bot, Cable, Check, ChevronRight, CircleCheck, FolderOpen, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge, Button, desk, useApp } from "./core";
import "./bridge.css";

const labels = {
  pending: "检测中",
  missing: "未安装",
  prepared: "待手动启用",
  disabled: "已停用",
  enabled: "已启用",
  incomplete: "缺少文件",
  unavailable: "未能检测",
  blocked: "需核对",
};

const explain = {
  pending: "正在核对本机插件登记…",
  missing: "需要子代理收件或让工作台随 Codex 启动时再安装。只用自动续跑可以跳过。",
  prepared: "已添加本机插件源。还差一步，请选择下方任一方式。",
  disabled: "在 Codex 的「插件 → 已安装」中找到「ChatContinue Bridge」，打开开关后回到这里。",
  enabled: "已在 Codex 中启用。旧会话可能还没加载工具，回到 Codex 查看可用工具。",
  incomplete: "请完整解压 Windows 免安装包，保留 codex-plugin 文件夹。",
  unavailable: "请核对 Codex 与工作台的安装位置，再重新检测。",
  blocked: "已有其他来源的插件或服务时，请先核对来源，避免重复安装。",
};

function display(info) {
  const state = info.state;
  return {
    label: info.verified ? "自检通过" : labels[state] || "未确认",
    tone: state === "enabled" ? "green" : state === "prepared" ? "blue" :
      ["incomplete", "blocked", "unavailable"].includes(state) ? "amber" : "",
    description: info.verified ? "已核对 Codex 登记和 4 项工具。自检使用空白配置，未发送消息。"
      : info.message || explain[state] || explain.unavailable,
  };
}

export function useBridgeStatus(page, hidden) {
  const [info, setInfo] = useState({ state: "pending" });
  const [working, setWorking] = useState("");
  const live = useRef(null);
  const reading = useRef(null);
  const last = useRef(0);
  async function refresh(op = "bridgeInfo") {
    const passive = op === "bridgeInfo";
    if (live.current || (passive && reading.current)) {
      if (!passive) throw Error("正在核对插件，稍后再试。");
      return;
    }
    // A pointer press can focus the WebView before click. Keep the current
    // controls enabled during passive reads or the click will be lost.
    if (!passive) {
      live.current = op;
      setWorking(op);
    }
    try {
      // The native manager serializes requests. Reserve a confirmed action
      // immediately, then let any earlier read finish before contacting it.
      if (!passive && reading.current) await reading.current.catch(() => {});
      const write = op === "bridgePrepare" || op === "bridgeEnable";
      const pending = desk(op, write ? { confirmed: true } : {});
      if (passive) reading.current = pending;
      const result = await pending;
      if (!Object.hasOwn(labels, result?.state)) throw Error("当前工作台不支持插件检测。");
      setInfo(result);
      last.current = Date.now();
      return result;
    } catch (e) {
      if (op !== "bridgeInfo") {
        // Installation can succeed before its acknowledgement arrives. Only re-read.
        try {
          const result = await desk("bridgeInfo");
          if (result?.state) setInfo(result);
        } catch {
          setInfo({ state: "unavailable" });
        }
        throw e;
      }
      setInfo({ state: "unavailable" });
    } finally {
      if (passive) reading.current = null;
      else {
        live.current = null;
        setWorking("");
      }
    }
  }
  useEffect(() => {
    if (hidden || !["activity", "settings", "agents", "access"].includes(page)) return;
    const focus = () => {
      if (Date.now() - last.current > 400) refresh();
    };
    focus();
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [page, hidden]);
  return { info, working, refresh, ...display(info) };
}

export function BridgePrompt({ compact = false }) {
  const a = useApp(), {info, label, tone, description} = a.bridge;
  const [skip, hide] = useState(localStorage.keduSkipBridge === "yes");
  const open = () => a.go("settings", {bridge:true});
  if (compact) return (
    <button className="health" onClick={open}>
      <Cable /><span>Bridge 插件</span><span className={"trim ink " + tone}>{label}</span><ChevronRight />
    </button>
  );
  if (info.state === "pending" || info.state === "enabled" || (skip && info.state === "missing")) return null;
  return (
    <section className="bridgePrompt" aria-label="插件提示">
      <Cable />
      <div className="grow">
        <strong>ChatContinue Bridge · {label}</strong>
        <small>{info.state === "missing" && a.overview?.follow
          ? "已选择随插件启动。安装并启用插件后，工作台才能随 Codex 启动。主会话续跑不受影响。"
          : description}</small>
      </div>
      <div className="row wrap">
        <Button onClick={open}>{info.state === "missing" ? "查看安装方式" : "查看步骤"}</Button>
        {info.state === "missing" && (
          <Button variant="link" onClick={() => { localStorage.keduSkipBridge = "yes"; hide(true); }}>暂不安装</Button>
        )}
      </div>
    </section>
  );
}

export function BridgeGuide() {
  const a = useApp(), b = a.bridge, {info, label, tone, description} = b;
  const {state, verified} = info;
  const pending = state === "pending" || !!b.working;
  const step = state === "enabled" ? 2 : state === "disabled" || state === "prepared" ? 1 : 0;
  const canWrite = info.hasCli && ["missing","prepared"].includes(state);
  function confirm(enable) {
    const action = enable ? "安装并启用" : "准备插件";
    a.confirm(action + "？",
      <>
        {info.simulated && <p className="notice blue">模拟体验 · 不会改动电脑或 Codex。</p>}
        <p>{enable
          ? "Codex 将安装并启用「ChatContinue Bridge」。加载后可恢复你已开启的本机接入和排班。"
          : "工作台会准备插件文件，并在 Codex 添加「ChatContinue · 本机」插件源。是否启用由你确认。"}
        </p>
        <div className="bridgePaths">
          <small>工作台 · 请保留在固定位置</small><code>{info.app}</code>
          <small>Codex 配置目录</small><code>{info.home}</code>
        </div>
        <small>仅配置此插件，不新增授权，不发测试消息。{enable ? "如需暂停投递，请先取消并暂停排班。" : "完成后，由你决定何时启用。"}</small>
      </>,
      enable ? "确认安装并启用" : "确认准备",
      async () => {
        await b.refresh(enable ? "bridgeEnable" : "bridgePrepare");
        localStorage.removeItem("keduSkipBridge");
        a.toast(enable ? "插件已启用，自检通过" : "已准备好，下一步手动启用");
      });
  }
  async function check() {
    const r = await b.refresh("bridgeCheck");
    a.toast(r.verified ? "自检通过 · 4 项工具" : "已重新检测 · " + display(r).label);
  }
  return (
    <section className="paper stack bridgeGuide" aria-label="Bridge 插件设置">
      <div className="row spread wrap">
        <div className="row wrap">
          <h2>ChatContinue Bridge</h2>
          <Badge tone={tone} dot>{label}</Badge>
          {info.simulated && <small>仅模拟</small>}
        </div>
        <Button disabled={pending} busy={b.working === "bridgeCheck"} icon={RefreshCw}
          onClick={check}>{state === "enabled" && !verified ? "运行自检" : "重新检测"}</Button>
      </div>
      <p role="status">{description}</p>
      {info.hasCli === false && <div className="notice amber">未找到 codex.exe。请先启动 Codex 或确认已安装 Codex CLI，再点「重新检测」。</div>}
      {["missing","prepared","disabled","enabled"].includes(state) && (
        <div className="bridgeSteps">
          <ol className="bridgeStepsBar" aria-label="插件配置进度">
            {["准备插件", "手动启用", "核对工具"].map((n, i) => (
              <li key={n} className={i < step || verified ? "done" : ""}
                aria-current={i === step && !verified ? "step" : undefined}>
                <i>{i < step || verified ? <Check /> : i + 1}</i>{n}
              </li>
            ))}
          </ol>
          {state === "missing" ? (
            <div className="bridgeAction">
              <p>工作台已附带插件。先把工作台放到固定位置，再添加本机插件源。</p>
              <Button disabled={!canWrite || pending} variant="primary" icon={Cable}
                onClick={() => confirm(false)}>自动准备插件</Button>
            </div>
          ) : state === "prepared" ? (
            <>
              <p>在 <b>Codex → 插件</b> 中选择 <b>ChatContinue · 本机</b>，安装并启用 <b>ChatContinue Bridge</b>。</p>
              <div className="bridgeAction">
                <small>找不到本机插件源？也可以在这里完成。</small>
                <Button disabled={!canWrite || pending} variant="primary" icon={ArrowRight}
                  onClick={() => confirm(true)}>手动安装并启用</Button>
              </div>
            </>
          ) : state === "disabled" ?
            <p>无需重新安装。启用后，点「重新检测」确认是否生效。</p> : (
            <>
              <p>{verified && <CircleCheck />} <b>{verified ? "下一步" : "检查插件"}</b>　{verified
                ? "在 Codex 的可用工具中查看 bridge_status。若当前会话没有加载，请先保存工作，再重新打开 Codex。"
                : "自检会核对本机目录和工具，不会连接模型、创建会话或消耗额度。"}</p>
              <div className="row wrap">
                <Button icon={Bot} onClick={() => a.go("agents")}>子代理收件</Button>
                <Button icon={Cable} onClick={() => a.go("access")}>管理外部接入</Button>
              </div>
            </>
          )}
        </div>
      )}
      <details open={!!a.route.bridge && (state === "missing" || state === "blocked" || state === "unavailable")}>
        <summary>手动安装、检查与卸载</summary>
        <div className="stack guideBody">
          <p>打开插件文件夹，双击 <b>Bridge.cmd</b>。选 <b>1</b> 准备插件，再到 Codex 手动安装。也可选 <b>4</b> 并输入 <b>Y</b>，确认安装并启用。</p>
          <small>选 2 自检，选 3 并确认可卸载本版插件。保留排班和授权。旧版或手动配置的 Bridge 正常工作时无需重复安装。</small>
          <Button icon={FolderOpen} onClick={() => desk("bridgeFolder", {})}>打开插件文件夹</Button>
        </div>
      </details>
      <div className="row wrap spread bridgeFoot">
        <small>主会话续跑由排班后台处理，不依赖插件。</small>
        <Button variant="link" icon={ShieldCheck} onClick={() => a.go("auto", {guide:true})}>设置自动续跑</Button>
      </div>
    </section>
  );
}
