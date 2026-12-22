import React, { useState, useRef } from "react";
import { FileUp, ExternalLink, Undo2, Trash2, Info } from "lucide-react";
import { Button, desk, useApp } from "./core";
import { amount } from "./ledger";
import {
  decodeBench,
  describeChange,
  importStatus,
  importBench,
  clearImport,
  restoreBench,
  maxBytes,
} from "./benchmarks";

const labels = ["Plus", "Pro 100", "Pro 200", "Pro 500", "Plus 5 小时"];
export function ReferenceLink() {
  const app = useApp();
  return (
    <Button
      icon={ExternalLink}
      title="在浏览器查看 ModelDial 套餐实测。此按钮仅打开网页。"
      onClick={async () => {
        if (!(await desk("subscriptionGuide")))
          app.toast("离线演示不会打开外部网站");
      }}
    >
      查看订阅实测
    </Button>
  );
}

export function BenchmarkButton() {
  const a = useApp();
  const { current } = importStatus();
  return (
    <Button
      icon={FileUp}
      onClick={() =>
        a.modal("本机折算基准", <ImportView />, { custom: true, wide: true })
      }
    >
      {current ? "管理导入" : "导入基准"}
    </Button>
  );
}
function ImportView() {
  const a = useApp(),
    file = useRef(null);
  const [stage, show] = useState(null),
    [error, warn] = useState(""),
    [loading, setLoading] = useState(false);
  const { current, previous } = importStatus();
  const next = stage?.data,
    removing = stage?.op === "clear";
  const preview = stage && describeChange(next);
  const same = stage?.op === "load" && next?.doc === current?.doc;
  function cancel() {
    show(null);
    warn("");
  }
  async function read(event) {
    const item = event.target.files?.[0];
    event.target.value = "";
    if (!item || loading) return;
    cancel();
    setLoading(true);
    try {
      if (!/\.json$/i.test(item.name))
        throw Error("请选择 JSON 格式的基准文件。");
      if (item.size > maxBytes) throw Error("基准文件最大为 32 KB。");
      const data = decodeBench(await item.text());
      show({ op: "load", data });
    } catch (e) {
      warn(
        e instanceof DOMException
          ? "无法读取文件，请检查权限和编码。"
          : e.message,
      );
    } finally {
      setLoading(false);
    }
  }
  function apply() {
    if (!stage || loading || same) return;
    try {
      if (removing) clearImport();
      else if (stage.op === "undo") restoreBench();
      else importBench(next.doc);
      a.ledger.refreshPricing();
      a.close();
      a.toast(
        removing
          ? "已清除导入，保留了手填基准"
          : stage.op === "undo"
            ? "已恢复上一份基准"
            : "已按本机基准重新折算",
      );
    } catch (e) {
      warn(e.message);
    }
  }
  return (
    <div className="stack importView">
      <input
        hidden
        ref={file}
        type="file"
        onChange={read}
        accept=".json,application/json"
        aria-label="本机折算文件"
      />
      <div className="fileStrip">
        <div>
          <strong>
            {current ? "当前使用 · " + current.date : "选择自己的折算数据"}
          </strong>
          <small>
            {current
              ? Object.keys(current.rows).length +
                " 个模型 · " +
                current.count +
                " 项基准"
              : "JSON · 32 KB 以内 · 仅在此设备读取"}
          </small>
        </div>
        <Button
          icon={FileUp}
          busy={loading}
          onClick={() => file.current.click()}
        >
          {stage || current ? "选择其他文件" : "选择文件"}
        </Button>
      </div>
      {error && (
        <small className="warnText" role="alert">
          {error}
        </small>
      )}
      {!stage && (
        <>
          <p>
            用于比较同一批用量在不同套餐下的成本。请只导入有权使用的美元 API
            等值，不要放入账号、密钥或会话内容。
          </p>
          {current && (
            <div className="row wrap">
              {previous && (
                <Button
                  icon={Undo2}
                  onClick={() => {
                    warn("");
                    show({ op: "undo", data: previous });
                  }}
                >
                  恢复上一份
                </Button>
              )}
              <Button
                icon={Trash2}
                onClick={() => {
                  warn("");
                  show({ op: "clear", data: null });
                }}
              >
                清除导入
              </Button>
            </div>
          )}
          <details className="fileFormat">
            <summary>文件格式与示例</summary>
            <small>
              以下为虚构数据。month 表示平均月，week
              表示周。只填已知项，可用的其他档位为 pro200 和 pro500。plus5h
              总是单独填写。
            </small>
            <pre>
              {JSON.stringify(
                {
                  schema: "kedu-benchmark-v1",
                  currency: "USD",
                  period: "month",
                  asOf: "2026-01-01",
                  models: {
                    "gpt-6.3-astra": { plus: 100, pro100: 500, plus5h: 10 },
                  },
                },
                null,
                2,
              )}
            </pre>
          </details>
          <small>
            同一项依次采用手填、导入、在线数据。每次导入会替换整份文件，保留上一份供撤回。不会更改实付月费、账号余量或自动续跑规则。
          </small>
        </>
      )}
      {stage && (
        <>
          <div className="stack tight" aria-live="polite">
            <strong>
              {removing
                ? "清除当前和上一份导入"
                : (stage.op === "undo" ? "恢复" : "预览") +
                  " · " +
                  next.date +
                  " · " +
                  Object.keys(next.rows).length +
                  " 个模型"}
            </strong>
            <span>
              {same
                ? "与当前导入相同，无需保存。"
                : "新增 " +
                  preview.added +
                  " 项　更新 " +
                  preview.changed +
                  " 项　移除 " +
                  preview.removed +
                  " 项　手填优先 " +
                  preview.shadowed +
                  " 项"}
            </span>
            {next?.period === "week" && (
              <small>
                已用每周等值 × 52 ÷ 12 换算平均月。Plus 5 小时单独保留。
              </small>
            )}
          </div>
          <div className="importGrid" tabIndex="0" aria-label="基准变更明细">
            <table>
              <thead>
                <tr>
                  <th>模型</th>
                  <th>套餐</th>
                  <th>当前</th>
                  <th>生效后</th>
                  <th>变化</th>
                </tr>
              </thead>
              <tbody>
                {preview.cells.map((c) => (
                  <tr key={c.model + c.i}>
                    <td>{c.model}</td>
                    <td>{labels[c.i]}</td>
                    <td>{amount(c.before)}</td>
                    <td>{amount(c.value)}</td>
                    <td>
                      {c.note}
                      {c.note === "保留手填" && c.input != null && (
                        <small>文件 {amount(c.input)}</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="fileNotice">
            <Info />
            {removing
              ? "清除后保留手填值，空项回退到已连接的数据源或本机校准。此操作不能撤回。"
              : stage.op === "undo"
                ? "恢复后会移除当前文件，手填值保持不变。"
                : "表内金额为月度 API 等值（美元），Plus 5 小时除外。仅覆盖导入层，手填值和排班保持不变。"}
          </small>
        </>
      )}
      <div className="row wrap fileFoot">
        {stage ? (
          <>
            <Button onClick={cancel}>返回</Button>
            <span className="fill" />
            <Button
              disabled={loading || same}
              variant={removing ? "danger" : "primary"}
              onClick={apply}
            >
              {removing
                ? "确认清除"
                : stage.op === "undo"
                  ? "确认恢复"
                  : "确认导入"}
            </Button>
          </>
        ) : (
          <Button onClick={a.close}>关闭</Button>
        )}
      </div>
    </div>
  );
}
