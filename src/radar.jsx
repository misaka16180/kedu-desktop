import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, ErrorBox, Load, useApp, useLoad, fmt } from "./core";

export function RadarDialog() {
  const app = useApp();
  const cached = useLoad(() => app.plan("radarLocal"));
  if (cached.busy && !cached.value) return <Load />;
  if (cached.error)
    return <ErrorBox message={cached.error} retry={cached.reload} />;
  return <RadarPanel radar={cached.value} onUpdate={cached.set} expanded />;
}
export function RadarPanel({ radar, onUpdate, expanded = false }) {
  const app = useApp(),
    [problem, fail] = useState("");
  const rows = Object.entries(radar?.items || {});
  return (
    <div className="stack radarPanel">
      <div className="row spread wrap">
        <div className="stack tight">
          {expanded ? (
            <strong>ModelDial Radar</strong>
          ) : (
            <h2>ModelDial 雷达测评</h2>
          )}
          <small>
            {radar?.published ? radar.published.slice(0, 10) + " · " : ""}
            {fmt(rows.length)} 组配置 · CC BY 4.0
          </small>
        </div>
        <Button
          icon={RefreshCw}
          title="仅请求 ModelDial 公开雷达数据。不会上传会话、更新订阅基准或调用模型。"
          onClick={async () => {
            fail("");
            try {
              const result = await app.plan("radar");
              if (!result) {
                fail("离线演示保留虚构样本。");
                return;
              }
              onUpdate(result);
              app.toast("已更新雷达测评样本，订阅基准不变");
            } catch (e) {
              fail(e.message);
            }
          }}
        >
          更新测评样本
        </Button>
      </div>
      {problem && (
        <small className="warnText" role="alert">
          {problem}
        </small>
      )}
      <small>
        这里展示公开评测任务的用量与参考费用。更新只请求测评样本，订阅折算基准保持不变，不上传会话。
      </small>
      <details open={expanded} className="sampleTable">
        <summary>按模型与思考强度查看</summary>
        {rows.length > 0 ? (
          <div className="importGrid" tabIndex="0" aria-label="雷达评测费用表">
            <table>
              <thead>
                <tr>
                  <th>模型</th>
                  <th>强度</th>
                  <th>输入</th>
                  <th>输出</th>
                  <th>参考费用</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([key, row]) => (
                  <tr key={key}>
                    <td>{key.split(":")[0]}</td>
                    <td>{key.split(":")[1]}</td>
                    <td>{fmt(row.input)}</td>
                    <td>{fmt(row.output)}</td>
                    <td>
                      {"$" +
                        Number(row.usd).toLocaleString("en-US", {
                          maximumFractionDigits: 4,
                          minimumFractionDigits: 2,
                        })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <small>暂无本机测评样本。</small>
        )}
      </details>
      <details className="radarSource">
        <summary>数据来源与许可</summary>
        <small>ModelDial Radar · 已筛选适用配置并整理字段</small>
        <small>https://modeldial.com/leaderboard/coding</small>
        <small>CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/</small>
        <small>批次　{radar?.batch || "演示数据"}</small>
        {radar?.published && (
          <small>
            发布于　
            {radar.published.replace("T", " ").replace(/\.\d+Z$/, " UTC")}
          </small>
        )}
      </details>
    </div>
  );
}
