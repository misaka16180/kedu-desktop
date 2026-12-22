import { ArrowUpRight, ChevronRight } from "lucide-react";
import { useApp, useTick, pct, duration, date, Hint } from "./core";
import {
  describe,
  windows,
  windowName,
  Detail,
  runtimeText,
  basisName,
  speedText,
} from "./usage";
import { amount } from "./ledger";
import { FeedShortcut } from "./subscriptionFeed";

function Period({ k, at, compact, showGate }) {
  const a = useApp(),
    q = a.live.quota,
    rules = a.live.rules;
  const d = describe(a, k, at);
  const left = d.left,
    valid = Number.isFinite(left);
  const low = valid && left <= 10;
  const floor = rules[k === "week" ? "minWeek" : "minShort"] || 0;
  const reached = valid && left <= floor && (floor === 0 || rules.enabled);
  const locked = q.blocked || q.allowed !== true;
  const span = k === "week" ? "每周" : "5 小时";
  const speed = d.rate;
  const gate = speed ? q.at + (3600 * (left - floor)) / speed : null;
  const due = gate && gate < d.reset && !reached;
  const unsure = d.t?.weak;
  const timeLeft = d.until && d.until > at && d.until < d.reset;
  const budget =
    valid &&
    left > 0 &&
    d.reset > at &&
    !locked &&
    !speed &&
    !reached &&
    floor > 0
      ? ((left - floor) * 3600) / (d.reset - at)
      : null;
  const estimate = locked
    ? "暂时受限"
    : !d.reset
      ? "待更新"
      : left === 0
        ? "已用完"
        : timeLeft
          ? d.until - at < 60
            ? "不足 1 分钟"
            : "约 " + runtimeText(d.until - at, unsure)
          : speed
            ? d.until <= at
              ? "接近用完"
              : d.t.state === "border"
                ? "可能到重置"
                : "可用到重置"
            : d.t?.state === "idle"
              ? "消耗已放缓"
              : d.t?.state === "flat"
                ? "余量未变"
                : "正在采样";
  const pace = speed
    ? "每小时 " + speedText(speed) + " · " + basisName(d.t)
    : d.title;
  let threshold =
    !valid || !d.reset
      ? "待更新"
      : locked
        ? "暂时受限"
        : reached
          ? "已触及"
          : !speed
            ? "暂无预测"
            : due
              ? gate <= at
                ? "即将触及"
                : gate - at < 60
                  ? "不到 1 分钟"
                  : "约 " + runtimeText(gate - at, unsure) + "后"
              : "预计不会触及";
  // Rounding two close estimates to the same hour hides the safety margin.
  const sameEstimate =
    unsure &&
    timeLeft &&
    due &&
    gate > at &&
    d.until - gate >= 60 &&
    runtimeText(gate - at, true) === runtimeText(d.until - at, true);
  if (sameEstimate) threshold = date(gate);
  let subtitle = !d.reset
    ? "等待新读数"
    : locked
      ? "等待服务恢复"
      : reached
        ? "暂停新的自动续跑"
        : !speed
          ? "等待读数更新"
          : due
            ? gate > at
              ? "预计 " + date(gate)
              : "等待新读数"
            : "按当前速度估算";
  if (sameEstimate) subtitle = "比用完早约 " + duration(d.until - gate);
  if (budget && budget >= 0.01) {
    threshold = "每小时 ≤ " + Math.floor(budget * 100) / 100 + "%";
    subtitle = "按此速度可撑到重置";
  }
  if (floor === 0) {
    threshold = "未设门槛";
    subtitle = "用量耗尽时等待恢复";
  }
  const open = () =>
    a.modal(windowName(k) + "用量与预测", <Detail k={k} />, { live: true });
  if (compact)
    return (
      <button
        type="button"
        className={
          "gauge miniPeriod" + (low || reached || locked ? " low" : "")
        }
        onClick={open}
        aria-description="查看预测、续跑门槛和重置时间"
      >
        <span className="miniWindow">
          <strong>{span}剩余</strong>
          <small>
            {reached && floor > 0
              ? "已触及 " + floor + "% 门槛"
              : timeLeft
                ? "可用" + estimate
                : estimate}
          </small>
        </span>
        <span className="miniBalance">{valid ? pct(left) : "—"}</span>
        <span className="miniReset">
          {d.reset ? duration(d.reset - at) + "后重置" : "正在核验"}
          <small>{d.reset ? date(d.reset) : d.title}</small>
        </span>
        <ChevronRight />
      </button>
    );
  return (
    <button
      type="button"
      className={
        "gauge quotaPeriod" +
        (low || reached || locked ? " low" : "") +
        (showGate ? " withGate" : "")
      }
      onClick={open}
      aria-description="查看消耗曲线和不同速度下的可用时间"
    >
      <span className="quotaItem balance">
        <span className="quotaLabel">{span}剩余</span>
        <span className="balancePair">
          <strong>{valid ? pct(left) : "—"}</strong>
          {valid && d.reset && !a.stale && (
            <span
              className="accountUsed"
              data-help="按 100% 减去账号剩余百分比计算，可能包含其他设备和共享用量。额外额度余额单独计算。"
            >
              已用 {pct(100 - left)}
            </span>
          )}
        </span>
        {valid ? (
          <span className="qTrack">
            <i style={{ width: left + "%" }} />
            {showGate && floor > 0 && <em style={{ left: floor + "%" }} />}
          </span>
        ) : (
          <small>等待读数</small>
        )}
      </span>
      <span className="quotaItem lifetime">
        <span className="quotaLabel">预计可用</span>
        <strong className={timeLeft ? "forecastValue" : "wordValue"}>
          {estimate}
        </strong>
        <small>{pace}</small>
      </span>
      {showGate && (
        <span className="quotaItem thresholdTime">
          <span className="quotaLabel">
            {budget >= 0.01
              ? "保留 " + floor + "% 的消耗预算"
              : floor > 0
                ? "触及 " + floor + "% 续跑门槛"
                : "自动续跑"}
          </span>
          <strong className={due && !sameEstimate ? "" : "wordValue"}>
            {threshold}
          </strong>
          <small>{subtitle}</small>
        </span>
      )}
      <span className="quotaItem resetTime">
        <span className="quotaLabel">下次重置</span>
        <strong>{d.reset ? duration(d.reset - at) + "后" : "—"}</strong>
        <small>{d.reset ? date(d.reset) : "等待重置时间"}</small>
      </span>
      <ChevronRight
        className="periodChevron"
        data-help="查看预测依据和不同速度下的可用时间"
      />
    </button>
  );
}
export function Allowance({ compact = false }) {
  const a = useApp(),
    q = a.live.quota,
    sub = a.ledger.sub,
    rules = a.live.rules,
    at = useTick(5000);
  const keys = windows(q),
    loading = q.unavailable === "loading" && !a.stale;
  const showGate =
    !!rules.enabled &&
    keys.some((k) => (k === "week" ? rules.minWeek : rules.minShort) > 0);
  const label = q.unavailable === "api" ? "API 密钥" : sub.name;
  const monthly =
    q.unavailable !== "api" && sub.fee != null
      ? amount(sub.fee, sub.fx).replace(/\.00$/, "") + "/月"
      : "";
  return (
    <section
      className={"quotaTile allowance" + (compact ? " compactAllowance" : "")}
    >
      <div className="quotaHead">
        <h3>{q.unavailable === "api" ? "用量来源" : "ChatGPT 套餐"}</h3>
        {label && (
          <button
            className="planLink"
            onClick={() => a.go("models")}
            data-help="查看套餐、订阅成本估算和单价"
          >
            <b>{label}</b>
            {monthly && (
              <span>
                {sub.yuan ? "实付 " : "约 "}
                {monthly}
              </span>
            )}
            <ChevronRight />
          </button>
        )}
        <Hint text="显示当前账号的套餐内可用量。时长按剩余百分比除以每小时消耗百分比估算。优先采用同一周期的实际读数，样本不足时按已核实的近期用量粗估。达到全局门槛后，受该规则约束的新续跑会等待，已有任务不会因此被强制停止。点击下方数据可试算不同消耗速度。" />
        <span className="fill" />
        {!compact && q.unavailable !== "api" && <FeedShortcut />}
        {a.stale && <small className="lastQuota">上次读数</small>}
        <button className="jump" onClick={() => a.go("usage")}>
          额度预测 <ArrowUpRight />
        </button>
      </div>
      {q.unavailable ? (
        <div className="noMeter">
          {q.unavailable === "api"
            ? "当前使用 API 密钥，可在下方查看本机用量和 API 估值。"
            : loading
              ? "正在读取套餐用量…"
              : "无法读取套餐用量，稍后自动重试。"}
          {loading && <div className="loadingTrack" />}
        </div>
      ) : (
        <div className="quotaPeriods">
          {keys.map((k) => (
            <Period
              key={k}
              k={k}
              at={at}
              compact={compact}
              showGate={showGate}
            />
          ))}
        </div>
      )}
    </section>
  );
}
