(() => {
  const now = Math.floor(Date.now() / 1000);
  const items = Array.from({ length: 48 }, (_, i) => {
    const names = [
      "设计春季展览海报",
      "团队文档 · 搜索与权限设计",
      "准备本周物理课堂演示",
      "制作视频片头与片尾字幕",
      "调整课程演示的配色",
      "检查接口错误和重试逻辑",
      "整理实验素材与交付目录",
      "翻译设计文档及开发说明",
    ];
    return {
      id: "f0000000-0000-4000-9000-" + String(i).padStart(12, "0"),
      name:
        names[i] ||
        (window.previewOnly
          ? [
              "活动排期",
              "核对印刷稿",
              "准备讲座提纲",
              "界面走查",
              "导出插图",
              "精简文案",
              "项目周报",
              "整理色板",
            ][i % 8] +
            " · 第 " +
            Math.floor(i / 8) +
            " 版"
          : "") ||
        "工作台交互设计 · " +
          i +
          " " +
          "特长标题 TEST Long filename ".repeat((i % 3) + 4),
      turn: "t" + i,
      time: now - 360 * i,
      direct: true,
      autoConfig: true,
      autoOk: true,
      eligible: i === 0,
      route: ["protected", "relay", "direct", "third", "switch"][i % 5],
      model: "gpt-6.3-astra",
      effort: "high",
      state:
        [
          "额度保护",
          "网络中断",
          "已结束",
          "已结束",
          "媒体输入不兼容",
          "已结束",
        ][i] || "已结束",
      errorClass: ["quota", "network", null, null, "media_unsupported"][i],
      cause: ["quota", "network"][i],
      cwd: "demo",
      ended: now - i * 10,
      provider: "custom",
      errorReason: i === 4 ? "此模型不支持当前媒体输入，不自动重发。" : null,
    };
  });
  const rules = {
    enabled: true,
    quota: true,
    network: true,
    held: false,
    version: "a",
    minShort: 5,
    minWeek: 0,
    text: "继续",
    openAfter: false,
    channelsSince: now - 1200,
    overrides: {},
    adoptions: {
      [items[1].id]: { eligible: true, turn: "t1", expires: now + 1200 },
    },
    status: "监听中",
  };
  const quota = {
    at: now,
    plan: "plus",
    active: ["short", "week"],
    allowed: true,
    blocked: false,
    short: { left: 5, reset: now + 3878 },
    week: { left: 64, reset: now + 385800 },
  };
  const usage = {
    short: {
      state: "depletes",
      fitSeconds: 480,
      rate: 37.5,
      eta: now + 480,
      early: now + 300,
      late: now + 700,
      budget: 4.5,
      error5: 0.37,
      checks: 4,
      points: Array.from({ length: 61 }, (_, i) => [
        now - 15 * (60 - i),
        14 - Math.floor((i * 9) / 60),
      ]),
    },
    week: {
      state: "reset",
      rate: 0.38,
      fitSeconds: 36000,
      points: [
        [now - 36000, 68],
        [now - 18000, 66],
        [now - 7200, 65],
        [now, 64],
      ],
    },
  };
  let jobs = [
    "waiting",
    "completed",
    "queued",
    "skipped",
    "paused",
    "failed",
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
  ].map((state, i) => ({
    key: "j" + i,
    version: "abc",
    state,
    updated:
      now -
      [
        10, 110, 780, 1400, 3600, 7200, 7900, 8300, 20000, 22600, 23500, 24700,
        27000, 28000, 30000, 36000,
      ][i],
    target: items[i % 7],
    due: now + 4183,
    start: now + 4183,
    expires: now + 40000,
    mode: i === 0 ? "auto" : "message",
    note:
      [
        "5 小时剩 5%，须高于 5%",
        "轮次已结束",
        "等待原会话接收",
        "已有更新轮次，未发送",
        "已手动暂停",
        "上游返回 HTTP 502",
      ][i] || "轮次已结束",
    text: "继续",
  }));
  const proc = { pid: 15680, mb: 142.5, born: "x", cpu: 2 };
  const q = {
    spacing: true,
    worker: true,
    workerInfo: { ...proc, pid: 24806 },
    watch: true,
    counts: { waiting: 1 },
    due: now + 4183,
  };
  const dashboard = {
    host: proc,
    desktop: { ...proc, pid: 34522 },
    now,
    queue: q,
    cores: 8,
    follow: true,
    service: "idle",
    agents: "running",
  };
  const sampling = { minutes: 5, last: now, nextAt: now + 300, failures: 0 };
  const data = () => ({
    sampling,
    quota,
    usage,
    jobs,
    rules,
    default: "继续",
    scope: "1",
  });
  const parent = items[0],
    child = { ...items[4], name: "视频素材助理", role: "素材核对", depth: 1 };
  const defaults = {
    rules: "你好 => 你好，我在。",
    policy: "只回答明确的常见问题。",
  };
  let routes = [
      { ...defaults, alias: "example", parent, child, enabled: false },
    ],
    mails = [];
  jobs[3].outcome = {
    code: "newer_turn",
    started: jobs[3].updated - 10,
    reconstructed: true,
  };
  jobs[3].target = { ...jobs[0].target, ended: jobs[3].updated - 5600 };
  jobs[3].mode = "auto";
  jobs[3].due = jobs[3].updated - 4;
  jobs[3].note = "已有新轮次，未重复发送。";
  let history = {};
  window.calls = [];
  // Purely local fixtures. Neither a key nor a network service is needed.
  let feed = {connected:false, serial:0, auto:false, error:""};
  function source(op,args) {
    const t = Math.floor(Date.now()/1000);
    if(op==="status") return feed;
    if(op==="connect"){
      if (window.feedReject) throw Error("数据源拒绝访问。请核对授权，再手动连接。");
      feed = {connected:true,serial:feed.serial+1,kind:args.kind,auto:args.auto,
        host:args.kind==="custom"?"example.org":"modeldial.com", good:t,checked:t,retryAt:t+60,nextAt:args.auto?t+86400:0,
        document:{schema:"kedu-benchmark-v1",currency:"USD",asOf:"2026-01-10",period:"month",
          models:{"gpt-6.3-astra":{plus:350,pro100:3000,pro200:7300,pro500:14600,plus5h:30},
            "gpt-6.2-sol":{plus:250,pro100:2100,pro200:6100,pro500:12000}}}};
    } else if(op==="refresh"){
      if (window.sourceOffline) feed={...feed,serial:feed.serial+1,checked:t,retryAt:t+60,error:"暂时连不上数据源，请稍后再试。"};
      else feed={...feed,serial:feed.serial+1,checked:t,good:t,error:"",retryAt:t+60,
        document:{...feed.document,asOf:"2026-01-11",models:{...feed.document.models,"gpt-6.3-astra":{...feed.document.models["gpt-6.3-astra"],pro100:3600}}}};
    } else if(op==="auto"){
      feed = {...feed,serial:feed.serial+1,auto:args.auto,nextAt:args.auto?t+86400:0};
    } else if(op==="clear")feed={connected:false,serial:feed.serial+1,auto:false,error:""};
    return feed;
  }
  window.mockSourceReady = () => {source("refresh");listener({data:{sourceChanged:true}});};
  window.state = { quota, items, jobs, rules, sampling, usage };
  window.signal = () => listener({ data: { changed: true } });
  let listener;
  window.chrome ??= {};
  window.chrome.webview = {
    addEventListener: (t, fn) => (listener = fn),
    postMessage(msg) {
      if (msg === "ready") {
        listener({ data: { navigation: "home" } });
        return;
      }
      if (typeof msg !== "object") return;
      const { op, id, data: x } = msg;
      if (msg.ns==="source") calls.push({id,op,ns:"source"}); else calls.push(msg);
      function reply() {
        if (msg.ns==="source") return source(op,x);
        switch (op) {
          case "sourceLicense":return false;
          case "subscriptionGuide": return false;
          case "radar": return null;
          case "radarLocal": return {items:{"gpt-6.3-astra:high":{input:123,output:32,usd:2.4}}};
          case "pulse": {
            if (window.pendingPage) {
              window.testLedger = window.pendingPage;
              window.pendingPage = null;
              return window.testLedger;
            }
            if (window.ledgerError) throw Error("测试数据源暂不可读");
            if (window.pushLedger) {
              window.pushLedger = false;
              return window.testLedger;
            }
            return { scope: window.scope || "1", same: true };
          }
          case "ccfeed": {
            const at = Math.floor(Date.now() / 1000),
              sc = window.scope || "1";
            if (window.ccError) return { scope: sc, error: "读取失败" };
            if (x.mark === "r" + (window.extra || 0))
              return { scope: sc, same: true, mark: x.mark, at };
            const rows = Array.from({ length: x.mark ? 1 : 418 }, (_, i) => [
              at - i * 139,
              items[i % 7].id,
              "gpt-6.3-astra",
              234420 - i,
              232718 - i,
              928 + i,
              0.1438232 + i / 4000,
              18224,
              47016,
              i % 9 !== 6 ? 200 : 502,
              "OpenAI Official",
              0,
              1,
              (window.extra || 0) + 10000 - i,
            ]);
            return {
              at,
              scope: sc,
              rows,
              mark: "r" + (window.extra || 0),
              append: !!x.mark,
            };
          }
          case "ledger": {
            if (window.ledgerError) throw Error("测试数据源暂不可读");
            if (window.testLedger) return window.testLedger;
            const at = Math.floor(Date.now() / 1000),
              meta = Object.fromEntries(
                items
                  .slice(0, 8)
                  .map((v, i) => [
                    v.id,
                    [v.name, i % 2 ? "custom" : "openai", v.model, false],
                  ]),
              ),
              events = [],
              http = [];
            for (let i = 0; i < 1750; i++) {
              const t = at - (i < 400 ? i * 154 + 5 : 62000 + (i - 400) * 1753),
                tid = items[(i * i + Math.floor(i / 5)) % 8].id,
                m = [
                  "gpt-6.3-astra",
                  "gpt-6.2-sol",
                  "ccs-relay/gpt-6.3-astra",
                  "gpt-6.1-terra",
                  "gpt-6-astra",
                ][i % 5];
              const n =
                2560 +
                Math.floor(
                  170000 *
                    Math.pow((1 + Math.cos(i / 11)) * 0.5, 2) *
                    (0.56 + 0.43 * Math.sin(i / 3)),
                );
              events.push([
                t,
                tid,
                m,
                n,
                Math.floor(n * 0.915),
                210 + (i % 360),
                18,
                "high",
                i % 20 !== 2,
                0,
                i % 5 === 2 || i % 12 === 5
                  ? null
                  : [quota.short.reset, quota.week.reset, ""],
              ]);
              if (i < 400)
                http.push([
                  t,
                  tid,
                  m,
                  i % 57 === 0 ? 502 : i % 35 === 0 ? 403 : 200,
                  i % 7 ? 1540 + i * 13 : null,
                  i % 3 ? "local" : "official",
                  i,
                ]);
            }
            if (window.example) {
              events.splice(
                0,
                3,
                ...[
                  [235200, 234668, 886],
                  [142384, 138784, 558],
                  [183319, 180181, 176],
                ].map(([i, c, o], j) => [
                  at - 3 - j,
                  items[j].id,
                  "gpt-6.3-astra",
                  i,
                  c,
                  o,
                  0,
                  "high",
                  true,
                  0,
                  [null, quota.week.reset, ""],
                ]),
              );
              events[3][10] = [at + 800, quota.week.reset, ""];
            }
            return {
              scope: window.scope || "1",
              at,
              meta,
              events,
              http,
              profile: "fake" + (window.scope || "1"),
              skipped: 1,
              forks: 1,
            };
          }
          case "sync": {
            if (window.syncFail) throw Error("暂时不可达");
            const snap = {
              ...data(),
              scope: window.scope || "1",
              syncedAt: Math.floor(Date.now() / 1000),
            };
            if (x.scope === snap.scope) {
              delete snap.quota;
              delete snap.usage;
              delete snap.sampling;
            }
            if (x.roster)
              snap.items = items.filter(
                (t) => !x.query || t.name.includes(x.query) || t.id === x.query,
              );
            return snap;
          }
          case "readMeter":
            if (window.failMeter) throw Error("暂时无额度数据");
            quota.at = sampling.last = Math.floor(Date.now() / 1000);
            sampling.nextAt = sampling.minutes
              ? quota.at + sampling.minutes * 60
              : null;
            rules.nextSweep = quota.at + 275;
            return { quota, usage, sampling };
          case "overview":
            return dashboard;
          case "board":
            return data();
          case "scan":
            return {
              ...data(),
              items: items.filter(
                (t) => !x.query || t.name.includes(x.query) || t.id === x.query,
              ),
            };
          case "meter":
            quota.at = Math.floor(Date.now() / 1000);
            return { usage, quota, sampling };
          case "sampleInterval":
            if (window.failSave)
              throw Error("未能保存后台采样间隔，已保留原设置。");
            sampling.minutes = x.minutes;
            sampling.nextAt = x.minutes ? now + x.minutes * 60 : null;
            return sampling;
          case "activity":
            return { jobs, scope: "1" };
          case "review":
            return {
              reviewed: "v",
              effects: [
                { name: items[0].name, id: items[0].id, change: "撤销" },
              ],
            };
          case "configure":
            Object.assign(rules, x, { version: "b" });
            return rules;
          case "change": {
            const j = jobs.find((j) => j.key === x.key);
            Object.assign(
              j,
              x.action === "edit"
                ? { text: x.text, due: x.due }
                : { state: x.action === "pause" ? "paused" : "ready" },
            );
            return jobs;
          }
          case "control":
            q.held = x.action === "hold";
            return dashboard;
          case "save":
            return jobs;
          case "list":
            return {
              items: items.filter(
                (t) => !x.query || t.name.includes(x.query) || t.id === x.query,
              ),
            };
          case "state":
            return {
              targets: [{ ...parent, alias: "studio", scope: "reply" }],
              pins: [],
              status: "接口未启用",
              enabled: false,
            };
          case "pin":
            return [x.id];
          case "agents":
            return { routes, defaults, jobs: [] };
          case "tree":
            return { parent: items.find((t) => t.id === x.id), nodes: [child] };
          case "childRequestInfo":
            return { latest: null };
          case "childPreview":
            return { prompt: "请创建一个直属子代理。" };
          case "childRequest":
            return { state: "queued" };
          case "dmView":
            return { items: mails };
          case "dmSend":
            mails.push({ ...x, status: "waiting", ts: now });
            return { items: mails };
          case "routeSwitch":
            if (!x.confirm) throw Error("Missing confirmation");
            routes[0].enabled = x.enabled;
            return true;
          case "simulate":
            return { message: "本机短句" };
          case "tokens":
            return {
              items: items.slice(0, 8).map((t, i) => ({
                ...t,
                groups: [{ ...t, input: 11300, cached: 7100, output: 1600 }],
                tokens: 12900,
                status: i < 3 ? "live" : "ended",
              })),
              at: now,
              radar: {
                items: {
                  "gpt-6.3-astra:high": { input: 123, output: 32, usd: 2.4 },
                },
              },
            };
          case "history":
            return {
              thread: { id: x.id },
              items:
                window.previewOnly && x.id === parent.id
                  ? [
                      {
                        type: "userMessage",
                        text: "把春季展览的海报分成两个尺寸。入口立牌和手机邀请函各用一版。",
                        time: (now - 315) * 1000,
                      },
                      {
                        type: "agentMessage",
                        text: "已整理两套版式。立牌把展名和日期放在上半区，手机邀请函保留了场馆地址与预约入口。",
                        time: (now - 272) * 1000,
                      },
                      {
                        type: "userMessage",
                        text: "先检查印刷版，哪些内容还需要确认？",
                        time: (now - 206) * 1000,
                      },
                      {
                        type: "agentMessage",
                        text: "印刷版已预留 3 毫米出血。还有两处待确认。\n\n1. 开幕时间暂填 10:00，等展厅排期确定。\n2. 右下角的预约码还在用占位图，印前需要替换。",
                        time: (now - 174) * 1000,
                      },
                    ]
                  : [
                      { type: "userMessage", text: "帮我检查素材列表。" },
                      { type: "agentMessage", text: "已核对素材文件和字幕。" },
                    ],
              pending: history[x.id] || [],
            };
          case "send":
            history[x.id] = [{ type: "queued", parts: x.input }];
            return { status: "queued", requestId: x.requestId };
          case "delivery":
            return { status: "queued" };
          case "diagnostic":
            return { selected: { status: "failed", http: 502, at: now } };
          default:
            throw Error("Unexpected op " + op);
        }
      }
      setTimeout(
        () => {
          try {
            listener({ data: { id, value: structuredClone(reply()) } });
          } catch (e) {
            listener({ data: { id, error: e.message } });
          }
        },
        op === "configure" || op === "sampleInterval" || op === "connect"
          ? 600
          : op === "history" && x.id === parent.id
            ? 180
            : 24,
      );
    },
  };
  window.hostNav = (n) => listener({ data: { navigation: n } });
})();
