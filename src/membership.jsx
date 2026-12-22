import { ShareDetail } from "./portion";
import { useState, useMemo } from "react";
import { PencilLine, ChevronDown, Check, ArrowUpRight } from "lucide-react";
import { useApp, KV, Button, Hint, Tabs } from "./core";
import { fmt, short, percent, amount } from "./ledger";
import { plans, comparePlans, baseline, monthlyBase, rates } from "./valuation";

import {
  manualFor,
  fromFile,
  fallbackFor,
  benchFor,
  basisOf,
  importStatus,
  saveBench,
} from "./benchmarks";
import { BenchmarkButton, ReferenceLink } from "./benchmarkPanel";
import { FeedCard } from "./subscriptionFeed";
function BenchEditor({ model }) {
  const a = useApp(),
    initial = manualFor(model).map((n) => (n === null ? "" : String(n)));
  const [values, change] = useState(initial),
    [error, warn] = useState("");
  const same = values.every((v, i) => v === initial[i]);
  return (
    <div className="stack">
      <p>
        为 {model} 填写用满相应周期额度时的 API
        等值，单位为美元。实际订阅价格请用「设置实付月费」。
      </p>
      <div className="benchFields">
        {[
          ...Object.values(plans).map((p) => p.name + " 每月"),
          "Plus 每 5 小时",
        ].map((label, i) => (
          <label key={label}>
            <span>{label}</span>
            <input
              type="number"
              min="0.01"
              max="10000000"
              step="any"
              placeholder={
                fallbackFor(model, i) != null
                  ? (fromFile(model, i) != null ? "导入 " : "在线 ") +
                    amount(fallbackFor(model, i))
                  : "未设置"
              }
              value={values[i]}
              onChange={(e) => {
                const next = values.slice();
                next[i] = e.target.value;
                change(next);
                warn("");
              }}
            />
          </label>
        ))}
      </div>
      <small>
        留空后依次采用导入值、在线数据或本机校准。手填值优先，在此设备按模型共享。仅影响估算，账号实际限额和续跑门槛保持不变。
      </small>
      {error && (
        <small role="alert" className="warnText">
          {error}
        </small>
      )}
      <div className="row spread">
        <Button
          onClick={() => {
            change(values.map(() => ""));
            warn("");
          }}
        >
          全部留空
        </Button>
        <Button
          variant="primary"
          disabled={same}
          onClick={() => {
            try {
              saveBench(
                model,
                values.map((v) => (v.trim() ? Number(v) : null)),
              );
              a.ledger.refreshPricing();
              a.close();
              a.toast("本机折算基准已保存");
            } catch (e) {
              warn(e.message);
            }
          }}
        >
          保存基准
        </Button>
      </div>
    </div>
  );
}
export function cachePercent(n) {
  if (!Number.isFinite(n)) return "—";
  if (n > 0 && n < 0.0005) return "<0.1%";
  if (n < 1 && n >= 0.9995) return ">99.9%";
  return percent(n);
}
export function Hits({ i, c }) {
  const hit = i > 0 && c != null ? c / i : null;
  return (
    <span
      className="hitCell"
      data-help={
        hit == null
          ? "无可用输入或缓存读数"
          : fmt(c) +
            " ÷ " +
            fmt(i) +
            " 输入 Tokens = " +
            (hit * 100).toFixed(3) +
            "%"
      }
    >
      <b>{cachePercent(hit)}</b>
      <small>{short(c)}</small>
    </span>
  );
}
export function MembershipDetail({ bill, fx }) {
  if (!bill) return null;
  const name = plans[bill.plan]?.name;
  return (
    <>
      {bill.official && <ShareDetail bill={bill} title="本笔额度占比估算" />}
      <KV label="识别依据">{bill.evidence}</KV>
      {bill.official && (
        <KV label="订阅成本估算">
          {bill.member != null
            ? name + " · " + amount(bill.member, fx)
            : name
              ? name + " · 缺少计价数据"
              : "该笔套餐待核实"}
        </KV>
      )}
      {bill.member != null && (
        <KV label="折算来源">
          {bill.memberSource ||
            (bill.memberBasis === "previous"
              ? "上周同档校准"
              : "本机周额度校准")}
        </KV>
      )}
      {bill.saved > 0 && (
        <KV label="缓存少计 · API 估值">{amount(bill.saved, fx)}</KV>
      )}
    </>
  );
}
function FeeEditor({ id }) {
  const a = useApp(),
    l = a.ledger,
    { sub } = l,
    [v, set] = useState(sub.yuan ? String(sub.yuan) : "");
  const active = id && l.feeKey === id;
  const ok =
    active && (!v || (+v >= 0.01 && +v <= 100000 && Number.isFinite(+v)));
  return (
    <div className="stack">
      <p>
        当前套餐为 {sub.name}。按月费 {amount(plans[sub.plan]?.usd)} 和参考汇率{" "}
        {sub.fx}，每月约 {amount(plans[sub.plan]?.usd, sub.fx)}。
      </p>
      <label className="row wrap">
        每月实付（元）
        <input
          className="monthlyInput"
          type="number"
          placeholder="留空按标准价"
          value={v}
          min="0.01"
          max="100000"
          step="0.01"
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <small>
        只在本机为这个账号的 {sub.name}{" "}
        保存。已确认属于这档套餐的历史记录也会按这个月费估算。其他套餐、实际订阅、额度和排班不受影响。
      </small>
      {!active && (
        <small className="warnText">当前账号或套餐有变动，请重新打开。</small>
      )}
      <div className="row spread">
        <Button onClick={() => set("")}>恢复标准价</Button>
        <Button
          variant="primary"
          disabled={!ok}
          onClick={() => {
            l.setFee(v ? Math.round(+v * 100) / 100 : null);
            a.close();
          }}
        >
          保存月费
        </Button>
      </div>
    </div>
  );
}
export function FeeButton() {
  const a = useApp(),
    l = a.ledger;
  if (!l.feeKey) return null;
  return (
    <Button
      icon={PencilLine}
      onClick={() => a.modal("设置实付月费", <FeeEditor id={l.feeKey} />)}
    >
      设置实付月费
    </Button>
  );
}
export function PlanPanel() {
  const a = useApp(),
    l = a.ledger,
    s = l.sub,
    g = l.total;
  const [model, pick] = useState("gpt-6.3-astra"),
    [compare, setCompare] = useState("all");
  const unassigned = g.officialCount - g.matched;
  const mode = unassigned ? compare : "all";
  const open = (provider) =>
    a.go("realtime", { source: "codex", span: l.span, provider });

  const report = useMemo(() => comparePlans(l.events, mode), [l.events, mode]);
  const imported = importStatus().current;
  const fee = s.fee != null ? amount(s.fee, s.fx) : null;
  return (
    <section className="tile membership">
      <div className="cap wrap">
        <h3>订阅成本估算</h3>
        <span className="planChip">
          {s.name || "套餐待核实"}
          {fee
            ? " · " +
              (s.yuan ? "实付 " : amount(plans[s.plan].usd) + " ≈ ") +
              fee +
              "/月"
            : ""}
        </span>

        <span className="fill" />
        <FeeButton />
      </div>
      <div className="valuationSummary">
        <div>
          <small>官方用量 · 已折算</small>
          <b>{l.money(g.member)}</b>
          <span>
            {g.matched} / {g.officialCount} 笔官方记录
          </span>
        </div>
        <div>
          <small>同一批用量 · API 估值</small>
          <b>{l.money(g.coveredApi)}</b>
          <span>已考虑输入缓存</span>
        </div>
        <div>
          <small>全部渠道 · API 估值</small>
          <b>{l.money(g.cost)}</b>
          <span>
            {g.missing ? g.missing + " 笔未计价" : fmt(g.count) + " 笔用量"}
          </span>
        </div>
        <div>
          <small>全部渠道 · 缓存命中率</small>
          <b>{cachePercent(g.rate)}</b>
          <span>缓存读取 {short(g.cached)}</span>
        </div>
      </div>
      <div className="coverage">
        {unassigned > 0 && (
          <button className="jump" onClick={() => open("@pending")}>
            查看 {unassigned} 笔官方未折算记录
            <ArrowUpRight />
          </button>
        )}
        {g.count > g.officialCount && (
          <button className="jump" onClick={() => open("@other")}>
            其他或待核实渠道 {g.count - g.officialCount} 笔<ArrowUpRight />
          </button>
        )}
        根据本机额度记录推断，按套餐用满时的比例分摊，不代表实际扣款。
      </div>
      <FeedCard />
      <div className="cap wrap">
        <h3>套餐对比</h3>
        <Hint text="每档都使用同一批官方记录和标准月费。没有模型基准时，本机周额度校准仅用于原套餐。不能覆盖整批用量的档位留空。各模型共享额度。" />
        <span className="fill" />
        {unassigned > 0 && (
          <Tabs
            label="套餐对比范围"
            list={[
              ["all", "全部官方"],
              ["priced", "已折算"],
              ["pending", "未折算"],
            ]}
            value={mode}
            onChange={setCompare}
          />
        )}
        <small>
          按标准月费试算 · {fmt(report.count)} / {fmt(report.total)} 笔
        </small>
      </div>
      <div className="planOptions">
        {report.entries.map((p) => (
          <div key={p.k} className={s.plan === p.k ? "current" : ""}>
            <span>
              {p.name}
              {s.plan === p.k && (
                <small>
                  <Check />
                  当前
                </small>
              )}
            </span>
            <b>{l.money(p.value)}</b>
            <small>{amount(p.usd, s.fx)}/月</small>
            <small
              className="planEvidence"
              data-help={
                p.missing
                  ? "这档套餐无法为选中范围内的 " +
                    fmt(p.missing) +
                    " 笔记录估价，避免低估合计。"
                  : p.local
                    ? "其中 " +
                      fmt(p.local) +
                      " 笔按原套餐的本机周额度占比估算，不会套用到其他套餐。"
                    : "当前选择的官方记录使用同一组月度基准试算。"
              }
            >
              {!report.count
                ? "等待可估记录"
                : p.missing
                  ? "缺少基准"
                  : p.local
                    ? p.local === report.count
                      ? "本机校准"
                      : "含本机校准"
                    : "按模型基准"}
            </small>
          </div>
        ))}
      </div>
      <div className="row wrap benchActions">
        <label>
          模型　
          <select
            aria-label="选择折算模型"
            value={model}
            onChange={(e) => pick(e.target.value)}
          >
            {Object.keys(rates).map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <Button
          onClick={() =>
            a.modal("设置模型折算基准", <BenchEditor model={model} />)
          }
        >
          设置折算基准
        </Button>
        <BenchmarkButton />
        <ReferenceLink />
      </div>
      {imported && (
        <small className="importLabel">
          已导入 {Object.keys(imported.rows).length} 个模型 · {imported.date} ·
          手填优先
        </small>
      )}
      {!Object.keys(baseline).length && (
        <small>
          尚未设置月度基准。有足够的本机周额度记录时，仍能估算原套餐成本。
        </small>
      )}
      <details className="baselineInfo">
        <summary>
          计算依据与模型基准 <span>{model}</span> <ChevronDown />
        </summary>
        <div className="stack">
          <p>
            同一项优先使用手填值，其次使用导入值，再用在线数据。单笔订阅成本估算
            = 标准 API 估值 × 月费 ÷ 该模型的平均月度 API
            等值。模型用量、缓存比例和套餐都会影响结果。不同套餐的单位成本可能相同。试算使用标准月费，同一批数据只在有足够依据的档位显示结果。
          </p>
          <div className="row wrap">
            <small>1 USD ≈ {s.fx} 元</small>
          </div>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>套餐</th>
                  <th>标准月费</th>
                  <th>月度 API 等值</th>
                  <th>标准折算比例</th>
                  <th>基准来源</th>
                </tr>
              </thead>
              <tbody>
                {report.entries.map((p, index) => (
                  <tr key={p.k}>
                    <td>{p.name}</td>
                    <td>{amount(p.usd)}</td>
                    <td>{amount(monthlyBase(model, p.k))}</td>
                    <td>
                      {monthlyBase(model, p.k)
                        ? ((100 * p.usd) / monthlyBase(model, p.k)).toFixed(3) +
                          "%"
                        : "—"}
                    </td>
                    <td>{basisOf(model, index) || "未设置"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            {benchFor(model)[4] != null ? (
              <>
                {"Plus 5 小时单独等值 " +
                  amount(benchFor(model)[4]) +
                  " · " +
                  basisOf(model, 4)}
                <br />
              </>
            ) : null}
            没有模型基准时，用校准的周占比乘以月费，再乘以 12 ÷
            52。缺少可信样本则暂不折算。估算不代表实际扣费。
          </small>
        </div>
      </details>
    </section>
  );
}
