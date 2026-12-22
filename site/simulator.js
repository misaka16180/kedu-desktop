// Synthetic data for the public preview. Kept separate from the desktop host.
const scenarios = [
  [
    "把采访剪成一分钟短片",
    "采访有五分钟，先帮我选一句能当开头的话。",
    "可以从摊主那句「我在这儿修了三十年的伞」开始。先听到声音，两秒后再切到他手里的伞。",
    "片尾留几秒比较好？",
    "留 6 秒。前 54 秒讲完他的故事，最后留一段收摊的声音，再出片名《等雨停》。",
    "按这个节奏，可以把试剪分成三段。\n\n00:00–00:12　开场，摊主自述。\n00:12–00:54　穿线、换伞骨，穿插两段采访。\n00:54–01:00　收摊，片名淡入。",
  ],
  [
    "修复手机端的搜索框",
    "手机上点搜索，键盘把最近记录遮住了。",
    "复现了，竖屏下最下面两项看不到。列表高度还按键盘出现前的窗口计算。",
    "先改这里，别动桌面布局。",
    "我会只调整窄屏下的可滚动区域，再用两种屏幕尺寸验证。",
    "把列表高度限制在键盘上方，同时保留清空按钮。下一步可以核对横屏和切换输入法的情况。",
  ],
  [
    "周末骑行路线",
    "周六从北门出发，来回不要超过 20 公里。",
    "沿湖往返约 16 公里。出发后先骑到栈桥，在旧码头休息，再沿原路返回。",
    "还有个朋友第一次骑车。",
    "那就在第 4 公里加一站，大家可以在栈桥决定要不要骑到码头。",
    "短线往返 8 公里，长线 16 公里。建议约好早上 8 点在北门集合。",
  ],
  [
    "整理书店的库存表",
    "有的书名相同，库存数量却对不上。",
    "精装和平装用了同一个名称。表里有 ISBN，可以用它区分。",
    "把没有编号的先单列。",
    "未填编号的 6 本放在待核对表里，其余按 ISBN 汇总。",
    "再加一列出版年份，方便你逐条核对那 6 本书。",
  ],
  [
    "给播客写章节标题",
    "第 12 期聊的是城市夜班，标题别太长。",
    "开头叫「凌晨两点的厨房」怎么样？后面可以用「最后一班车」和「天亮前」。",
    "把听众来信放最后。",
    "好的，最后一节叫「下班路上的信」。",
    "章节顺序是凌晨两点的厨房、最后一班车、天亮前、下班路上的信。",
  ],
  [
    "检查订单导出功能",
    "导出的长订单号在表格里变成了科学计数法。",
    "导出时写成了数字。订单号只需要展示，可以存成文本。",
    "开头是 0 的也要保留。",
    "我会用两个前导零的样例做一次往返检查。",
    "复核时会逐字比对订单号，并检查筛选和排序后能否对应原订单。",
  ],
  [
    "给相册加按月筛选",
    "照片太多了，我想直接跳到去年十月。",
    "可以在年份旁放月份选择器，只列出有照片的月份。",
    "还要支持回到全部照片。",
    "在所选月份后面放一个清除按钮，点一下回到全部照片。",
    "月份选择会保留原来的排序方式，切换回来仍停在刚才那张照片。",
  ],
  [
    "准备课堂小实验",
    "怎么用一张纸讲空气阻力？",
    "拿两张一样的纸，把一张揉成团，另一张保持展开，从同一高度同时松手。",
    "学生应该先做什么？",
    "先猜哪张先落地，写下理由，再做三次观察。",
    "最后把展开的纸也揉成团，重复实验，比较两次结果。",
  ],
  [
    "更新报销说明",
    "同事总是漏填出差日期。",
    "把出发、返程日期放在第一步，发票信息放在后面。",
    "加个简短例子。",
    "示例可以写成「周三出发，周五返回，共三天」。",
    "下方再补一句，跨月出差也要填完整的起止日期。",
  ],
  [
    "画一张咖啡风味卡",
    "给第一次买豆子的人看，怎么解释这款咖啡？",
    "可以写「闻着像橙皮，放凉后有点像蜂蜜水」。",
    "别写得太满。",
    "那正面只留「柑橘香，回味微甜」。",
    "冲煮建议放在背面，先从一份咖啡、十五份水试起。",
  ],
  [
    "排查周报里的重复数据",
    "周报显示 12 次提交，明细只有 11 次。",
    "有一条记录在两次同步里各出现了一遍。",
    "以后按什么合并？",
    "按项目和提交编号一起判断，保留时间较新的一条。",
    "合并后还应保留原始导入记录，方便追查差异。",
  ],
  [
    "规划阳台菜园",
    "阳台只有上午有阳光，先种什么？",
    "可以从一盆生菜和一盆薄荷开始，薄荷单独种。",
    "两个盆怎么摆？",
    "生菜放光照更久的一侧，给薄荷留出通风空间。",
    "先记一周每天有几小时直射光，再根据叶片状态调整位置。",
  ],
];
const clock = () => Math.floor(Date.now() / 1000);
const at = clock(),
  scope = "demo",
  nowId = () => crypto.randomUUID();
const uuid = (i) =>
  [
    "b71c9a62",
    "a28fe791",
    "d591ac74",
    "9502fc37",
    "84b1de65",
    "493cbda8",
    "ea7cd921",
    "5c661d42",
    "fc323ec0",
    "af524c37",
    "7b8a6efd",
    "9f8e4ca1",
  ][i];
const items = scenarios.map(([name], i) => {
  const time =
    at -
    [16, 64, 576, 1390, 2120, 3380, 5450, 8010, 9900, 12700, 16320, 19200][i];
  return {
    name,
    id: uuid(i) + "-a3de-4462-839c-1dfc" + uuid(i),
    turn: "sample-" + uuid(i),
    time,
    direct: true,
    autoConfig: true,
    autoOk: true,
    eligible: i === 1,
    route: i === 5 ? "relay" : "direct",
    model: [3, 7, 9].includes(i) ? "gpt-6.2-sol" : "gpt-6.3-astra",
    effort: "high",
    state: i === 1 ? "网络中断" : "已结束",
    cause: i === 1 ? "network" : null,
    errorClass: i === 1 ? "network" : null,
    errorReason: i === 1 ? "上游连接中断，等待网络恢复。" : null,
    ended: time,
    cwd: "sample",
    provider: i === 5 ? "custom" : "openai",
  };
});
const parent = items[0];
const threads = new Map(
  items.map(({ id, time }, i) => [
    id,
    scenarios[i]
      .slice(1, 5)
      .map((text, k) => ({
        type: k % 2 ? "agentMessage" : "userMessage",
        text,
        time: (time - [290, 220, 122, 0][k]) * 1000,
      })),
  ]),
);
threads
  .get(items[0].id)
  .splice(2, 0, {
    type: "fileChange",
    text: "剪辑提纲.md · 更新开头的旁白",
    time: (parent.time - 201) * 1000,
  });
const pins = [],
  deliveries = new Map(),
  queue = new Map(),
  agentTree = new Map(),
  inbox = new Map(),
  spawned = new Map();
const rules = {
  enabled: true,
  quota: true,
  network: true,
  held: false,
  version: "0",
  minShort: 5,
  minWeek: 5,
  text: "继续",
  openAfter: false,
  channelsSince: at - 7200,
  overrides: {},
  adoptions: {},
  status: "监听中",
};
const quota = {
  at,
  plan: "plus",
  active: ["short", "week"],
  allowed: true,
  blocked: false,
  short: { left: 62, reset: at + 8040 },
  week: { left: 78, reset: at + 363840 },
};
const usage = {};
for (const [key, rate, spent, duration] of [
  ["short", 13.8, 38, 9960],
  ["week", 1.14, 22, 240960],
]) {
  const left = quota[key].left,
    span = Math.round((left * 3600) / rate),
    eta = at + span;
  usage[key] = {
    state: eta < quota[key].reset ? "depletes" : "reset",
    rate,
    eta,
    early: eta - Math.round(span * 0.13),
    late: eta + Math.round(span * 0.19),
    fitSeconds: duration,
    checks: 12,
    points: Array.from({ length: 61 }, (_, i) => [
      at - Math.round((duration * (60 - i)) / 60),
      100 - Math.round((spent * i) / 60),
    ]),
  };
}
let seq = 8235;
const random = () => (seq = (seq * 48271) % 2147483647) / 2147483647;
const ledger = {
  at,
  scope,
  profile: "preview",
  meta: {},
  events: [],
  http: [],
  skipped: 0,
  forks: 0,
};
for (const t of items) ledger.meta[t.id] = [t.name, t.provider, t.model, false];
function event(t, moment) {
  const input = Math.round(6200 + random() * 46800),
    cached = Math.floor(input * (0.84 + 0.155 * random())),
    output = Math.round(180 + random() * 780);
  const week = quota.week.reset,
    short = quota.short.reset;
  const end = (x, v) => x - Math.floor((x - moment) / v) * v;
  ledger.events.push([
    moment,
    t.id,
    t.model,
    input,
    cached,
    output,
    0,
    t.effort,
    true,
    0,
    t.provider === "openai"
      ? [end(short, 18000), end(week, 604800), "plus"]
      : null,
  ]);
  ledger.http.push([
    moment,
    t.id,
    t.model,
    200,
    Math.round(1100 + random() * 15300),
    "local",
    ledger.events.length,
  ]);
}
for (let day = 0; day < 30; day++) {
  for (const t of items) {
    const start =
      t.time - day * 86400 - (day ? Math.floor(random() * 4100) : 0);
    const count = day
      ? Math.floor(random() * 10)
      : [87, 59, 95, 91, 65, 51, 38, 75, 47, 34, 30, 25][items.indexOf(t)];
    for (let j = 0; j < count; j++)
      event(
        t,
        start - Math.round(j * (day ? 190 : 25) * (1.1 + 0.55 * random())),
      );
  }
}
ledger.http.push([
  items[1].time,
  items[1].id,
  items[1].model,
  502,
  3050,
  "local",
  ledger.events.length + 1,
]);
for (const k of ["events", "http"]) ledger[k].sort((a, b) => b[0] - a[0]);
let lastLedger = 0,
  rev = 1,
  simulationAt = at;
function tick() {
  const time = clock();
  if (time - simulationAt >= 9) {
    simulationAt = time;
    const t = items[0];
    event(t, time);
    ledger.events.unshift(ledger.events.pop());
    ledger.http.unshift(ledger.http.pop());
    t.time = time;
    ledger.at = time;
    rev++;
  }
}
const jobs = [
  ["waiting", 1, 46, "上游连接中断，等待 90 秒后核验", "继续", "auto", 26],
  [
    "waiting",
    0,
    161,
    "今晚 21:00 发送",
    "把片尾的字幕和旁白再核对一遍。",
    "message",
    4305,
  ],
  ["completed", 3, 1389, "已收到回复", "整理未填编号的书。", "message", -1470],
  ["skipped", 2, 2010, "出现更新的轮次，已跳过", "继续", "auto", -2020],
  ["completed", 5, 3380, "已收到回复", "核对前导零。", "message", -3750],
  ["completed", 7, 8010, "已收到回复", "补充实验步骤。", "message", -8500],
].map(([state, i, age, note, text, mode, diff], n) => ({
  key: "example" + n,
  version: "1",
  state,
  updated: at - age,
  target: { ...items[i] },
  note,
  text,
  mode,
  start: at + diff,
  due: at + diff,
  expires: at + diff + 28800,
}));
// A separate URL offers a blank account without disturbing the active example.
const firstRun = location.hash === "#setup";
if (firstRun) {
  Object.assign(rules, {
    enabled: false, network: false, quota: false, version: "", status: "",
    minWeek: 0, wakeStalled: false, spread: [],
  });
  jobs.length = 0;
}
const allowedInDemo = (p, target) =>
  p.enabled && (p.overrides?.[target.id]?.[target.cause] ?? p[target.cause]);
let next = 0,
  preset = "继续",
  follows = false,
  agentEnabled = false;
const sampling = { minutes: 5, last: at, nextAt: at + 300, failures: 0 };
const defaults = {
  rules: "进度 => 已整理 3 段字幕，等待片尾确认。",
  policy: "回答字幕进度问题，其他请求交给主会话。",
};
const child = {
  ...parent,
  id: "child-sample-841ca125",
  name: "字幕校对",
  role: "核对旁白与字幕",
  depth: 1,
};
agentTree.set(parent.id, [child]);
const routes = [
  { ...defaults, alias: "subtitles", parent, child, enabled: false },
];
const targets = [{ ...parent, alias: "video", scope: "reply" }];
function board() {
  const active = jobs.filter((j) =>
    ["ready", "waiting", "queued"].includes(j.state),
  );
  const proc = { pid: 15680, mb: 74.5, born: "demo", cpu: 1 };
  return {
    host: proc,
    desktop: { ...proc, pid: 12341 },
    now: clock(),
    cores: 8,
    follow: follows,
    service: agentEnabled ? "running" : "idle",
    agents: routes.some((r) => r.enabled) ? "running" : "idle",
    queue: {
      held: rules.held,
      spacing: true,
      worker: !rules.held && (rules.enabled || !!active.length),
      workerInfo: rules.held || (!rules.enabled && !active.length) ? null : { ...proc, pid: 24806 },
      watch: rules.enabled && !rules.held,
      counts: Object.fromEntries(
        [...new Set(jobs.map((j) => j.state))].map((s) => [
          s,
          jobs.filter((j) => j.state === s).length,
        ]),
      ),
      due: active.length ? Math.min(...active.map((j) => j.due)) : null,
    },
  };
}
const find = (id) => items.find((t) => t.id === id);
const list = (x) =>
  items
    .filter(
      (t) =>
        !x.query ||
        [t.name, t.id].some((s) =>
          s.toLowerCase().includes(x.query.toLowerCase()),
        ),
    )
    .sort(
      (a, b) =>
        Number(pins.includes(b.id)) - Number(pins.includes(a.id)) ||
        b.time - a.time,
    );
function replyTo(id, input) {
  const lines = threads.get(id),
    i = items.indexOf(find(id)),
    sample = scenarios[i];
  const text = input
    .filter((t) => t.type === "text")
    .map((t) => t.text)
    .join("\n")
    .trim();
  const files = input.filter((t) => t.type !== "text");
  const times = lines.filter((r) => r.example).length;
  const answer = files.length
    ? "已收到演示附件。这是本页生成的样张，不会读取你电脑上的文件。"
    : /谢谢|多谢/.test(text)
      ? "不客气。随时可以回到这条会话，接着之前的内容往下做。"
      : times === 0 || /继续|安排|下一步/.test(text)
        ? sample[5]
        : "演示会话已记下你的第 " +
          (times + 1) +
          " 条消息。这一页不会调用模型。你可以在「事件」核对消息，或点右上角的日历安排下一次跟进。";
  lines.push(
    { type: "userMessage", text, parts: files, time: Date.now() },
    { type: "agentMessage", example: true, text: answer, time: Date.now() },
  );
  const t = find(id);
  t.time = t.ended = clock();
  t.state = "已结束";
  t.cause = t.errorClass = t.errorReason = null;
  t.eligible = false;
  for (const j of jobs)
    if (j.mode === "auto" && j.target.id === id && j.state === "waiting")
      Object.assign(j, {
        state: "skipped",
        updated: clock(),
        note: "会话已有新消息，已跳过。",
      });
  event(t, clock());
  ledger.events.unshift(ledger.events.pop());
  ledger.http.unshift(ledger.http.pop());
  ledger.at = clock();
  rev++;
}
let feed = { connected: false, serial: 0, auto: false, error: "" };
function source(op, x) {
  const t = clock();
  if (op === "connect") {
    if (x.kind === "custom")
      throw Error("演示不接收真实接口或密钥。请选择 ModelDial 示例。");
    feed = {
      connected: true,
      serial: feed.serial + 1,
      kind: x.kind,
      auto: x.auto,
      host: "modeldial.com",
      good: t,
      checked: t,
      retryAt: t + 60,
      nextAt: x.auto ? t + 86400 : 0,
      document: {
        schema: "kedu-benchmark-v1",
        currency: "USD",
        asOf: "2026-12-21",
        period: "month",
        models: {
          "gpt-6.3-astra": {
            plus: 640,
            pro100: 3000,
            pro200: 7300,
            pro500: 14600,
            plus5h: 58,
          },
          "gpt-6.2-sol": {
            plus: 360,
            pro100: 2100,
            pro200: 6100,
            pro500: 12000,
            plus5h: 33,
          },
        },
      },
    };
  } else if (op === "clear")
    feed = {
      connected: false,
      serial: feed.serial + 1,
      auto: false,
      error: "",
    };
  else if (op === "refresh")
    Object.assign(feed, {
      good: t,
      checked: t,
      retryAt: t + 60,
      serial: feed.serial + 1,
    });
  else if (op === "auto")
    Object.assign(feed, {
      auto: x.auto,
      nextAt: x.auto ? t + 86400 : 0,
      serial: feed.serial + 1,
    });
  if (op !== "status" && !x.initial) infoBox("仅切换示例折算数据，未访问网络");
  return feed;
}
source("connect", { kind: "modeldial", auto: false, initial: true });
let listener;

const data = () => ({
  sampling,
  quota,
  usage,
  jobs,
  rules,
  default: preset,
  scope,
});
function jobFor(t, x) {
  return {
    target: { ...t },
    state: "waiting",
    version: "1",
    key: "new" + next++,
    updated: clock(),
    due: x.due || clock() + 30,
    start: x.due || clock() + 30,
    expires: (x.due || clock()) + 28800,
    mode: x.mode || "auto",
    text: x.text ?? rules.text,
    openAfter: false,
    note: "演示排班，等待核验",
  };
}
// Keep each stage visible across the workbench's 8–12 second refreshes.
// Only the seeded interruption uses staged receipts. No background timers.
const demoResume = jobs.find((j) => j.key === "example0");
function advanceResume(j, now) {
  const thread = find(j.target.id);
  if (!thread?.cause || thread.turn !== j.target.turn || queue.get(thread.id)?.length) {
    Object.assign(j, {
      state: "skipped",
      updated: now,
      checkAt: null,
      note: "原会话已有新消息，已跳过自动续跑。",
    });
    return;
  }
  if (!j.queuedAt) {
    Object.assign(j, {
      state: "queued",
      queuedAt: now,
      updated: now,
      checkAt: now + 12,
      note: "已入队，等待原会话启动新轮次。",
    });
  } else if (!j.turnStartedAt) {
    if (now < j.checkAt) return;
    Object.assign(j, {
      state: "seen",
      turnId: "demo-" + j.key,
      turnStartedAt: now,
      updated: now,
      checkAt: null,
      note: "已启动，等待示例会话回复。",
    });
  } else if (now >= j.turnStartedAt + 12) {
    Object.assign(j, {
      state: "completed",
      activityAt: now,
      updated: now,
      note: "已收到回复，可在原会话查看示例内容。",
    });
    replyTo(thread.id, [{ type: "text", text: j.text }]);
    thread.turn = j.turnId;
  }
}
function processDue(op, x) {
  if (rules.held) return;
  for (const j of jobs) {
    if (j === demoResume) {
      // Give a simultaneous user action priority over advancing the receipt.
      if (op === "pauseAll" || (op === "control" && x.action === "hold") ||
          (op === "change" && x.key === j.key) ||
          (op === "send" && x.id === j.target.id)) continue;
      if (j.state === "queued" || j.state === "seen") {
        advanceResume(j, clock());
        continue;
      }
    }
    if (!["ready", "waiting"].includes(j.state) || j.due > clock()) continue;
    if (j.mode === "auto" && !allowedInDemo(rules, j.target)) {
      Object.assign(j, {
        state: "cancelled",
        note: "续跑规则已关闭",
        updated: clock(),
      });
      continue;
    }
    if (j === demoResume) {
      advanceResume(j, clock());
      continue;
    }
    if (j.mode === "notify") {
      Object.assign(j, {
        state: "notified",
        updated: clock(),
        note: "已在演示页提醒",
      });
      continue;
    }
    Object.assign(j, {
      state: "completed",
      updated: clock(),
      note: "示例会话已回复",
      turnId: "demo-" + j.key,
    });
    replyTo(j.target.id, [{ type: "text", text: j.text }]);
  }
}
let pluginState = "missing";
function simulatedPlugin(verified = false) {
  return {state:pluginState, verified, simulated:true, hasCli:true,
    app:"示例目录 / ChatContinue", home:"示例用户 / .codex"};
}
function respond(ns, op, x) {
  if (ns === "source") return source(op, x);
  const t = clock();
  processDue(op, x);
  switch (op) {
    case "sync":
    case "scan":
    case "board":
      return {
        ...data(),
        syncedAt: t,
        ...(x.roster || op === "scan" ? { items: list(x) } : {}),
      };
    case "meter":
    case "readMeter":
      quota.at = sampling.last = t;
      sampling.nextAt = sampling.minutes ? t + sampling.minutes * 60 : null;
      return { sampling, quota, usage };
    case "overview":
    case "timeline":
      return board();
    case "sampleInterval":
      sampling.minutes = x.minutes;
      sampling.nextAt = x.minutes ? t + x.minutes * 60 : null;
      return sampling;
    case "control":
      if (x.action === "hold" || x.action === "resume")
        rules.held = x.action === "hold";
      if (x.action === "follow" || x.action === "unfollow")
        follows = x.action === "follow";
      return board();
    case "ledger":
    case "pulse": {
      tick();
      if (op === "pulse" && lastLedger === rev) return { scope, same: true };
      lastLedger = rev;
      return ledger;
    }
    case "ccfeed": {
      tick();
      const mark = String(rev);
      if (x.mark === mark) return { scope, same: true, mark, at: t };
      const rows = ledger.events.map(([stamp, id, model, n, hit, out], i) => [
        stamp,
        id,
        model,
        n,
        hit,
        out,
        ((n - hit) * 8 + hit * 0.4 + out * 40) / 1e6,
        810 + (i % 1900),
        17350 + (i % 900),
        200,
        find(id)?.provider === "openai" ? "OpenAI Official" : "RelayCore",
        0,
        1,
        ledger.events.length - i,
      ]);
      return { scope, at: t, rows, mark, append: false };
    }
    case "radar":
    case "radarLocal":
      return {
        items: {
          "gpt-6.3-astra:high": { input: 6200, output: 610, usd: 0.08 },
        },
      };
    case "activity":
    case "jobs":
      return { jobs, scope };
    case "list":
      return { items: list(x) };
    case "tokens":
      return {
        items: items.map((v) => ({
          ...v,
          groups: [],
          tokens: ledger.events
            .filter((r) => r[1] === v.id)
            .reduce((n, b) => n + b[3] + b[5], 0),
          status: "ended",
        })),
        at: t,
      };
    case "rules":
      return rules;
    case "review":
      return {
        reviewed: "preview",
        effects: jobs
          .filter(
            (j) =>
              j.mode === "auto" &&
              j.state === "waiting" &&
              !allowedInDemo(x, j.target),
          )
          .map((j) => ({
            name: j.target.name,
            id: j.target.id,
            change: "撤销",
          })),
      };
    case "configure":
      Object.assign(rules, x, {
        version: String(+rules.version + 1),
        status: x.enabled ? "监听中" : "已关闭",
      });
      for (const j of jobs)
        if (
          j.mode === "auto" &&
          j.state === "waiting" &&
          !allowedInDemo(rules, j.target)
        )
          Object.assign(j, {
            state: "cancelled",
            note: "规则已关闭",
            updated: t,
          });
      return rules;
    case "default":
      preset = x.value;
      return preset;
    case "save":
      for (const v of x.targets) jobs.unshift(jobFor(find(v.id), x));
      infoBox("已加入演示排班，可在任务记录中调整");
      return jobs;
    case "adopt":
      jobs.unshift(jobFor(find(x.id), {}));
      return jobs;
    case "pauseAll":
      rules.held = true;
      return jobs;
    case "receipt":
    case "change": {
      const j = jobs.find((v) => v.key === x.key);
      if (j && op === "change") {
        const action = x.action;
        if (j === demoResume) {
          if (!["waiting", "ready", "paused", "queued", "seen"].includes(j.state))
            return jobs;
          if (action === "resume" && j.state !== "paused") return jobs;
          if (!["pause", "cancel", "resume", "edit"].includes(action)) return jobs;
          if (action === "edit" && j.queuedAt) return jobs;
          if (action === "resume" && j.queuedAt) {
            j.state = j.turnStartedAt ? "seen" : "queued";
            j.note = j.turnStartedAt ? "已启动，等待示例会话回复。" : "已入队，等待原会话启动新轮次。";
            j.updated = t;
            return jobs;
          }
          if (action === "cancel") j.checkAt = null;
        }
        if (action === "edit")
          Object.assign(j, { text: x.text ?? j.text, due: x.due || j.due });
        else
          j.state =
            action === "pause"
              ? "paused"
              : action === "cancel"
                ? "cancelled"
                : "waiting";
        j.note =
          { pause: "已手动暂停", cancel: "已取消", edit: "排班已修改" }[
            action
          ] || "等待核验";
        j.updated = t;
      }
      return jobs;
    }
    case "state":
      return {
        targets,
        pins,
        status: agentEnabled ? "接口已启用" : "接口未启用",
        enabled: agentEnabled,
        running: agentEnabled,
      };
    case "pin": {
      if (pins.includes(x.id)) pins.splice(pins.indexOf(x.id), 1);
      else pins.push(x.id);
      return pins;
    }
    case "history":
      return {
        thread: { id: x.id },
        items: threads.get(x.id) || [],
        pending: queue.get(x.id) || [],
      };
    case "send": {
      if (deliveries.has(x.requestId)) return deliveries.get(x.requestId);
      const r = { status: "queued", requestId: x.requestId };
      deliveries.set(x.requestId, r);
      queue.set(x.id, [
        ...(queue.get(x.id) || []),
        {
          type: "queued",
          requestId: x.requestId,
          parts: x.input,
          time: Date.now(),
        },
      ]);
      infoBox("已加入演示队列。点击「查回执」查看回复");
      return r;
    }
    case "delivery": {
      const r = deliveries.get(x.requestId);
      if (!r) return { status: "unconfirmed" };
      const pending = queue.get(x.id) || [],
        m = pending.find((v) => v.requestId === x.requestId);
      if (m) {
        replyTo(x.id, m.parts);
        queue.set(
          x.id,
          pending.filter((v) => v !== m),
        );
        r.status = "completed";
        r.turnId = "example-" + t;
      }
      return r;
    }
    case "diagnostic": {
      const thread = find(x.id);
      return {
        selected: {
          status: thread?.cause ? "failed" : "completed",
          http: thread?.cause ? 502 : 200,
          at: thread?.time || at,
        },
        recent: [],
      };
    }
    case "agents":
      return {
        routes,
        defaults,
        jobs: [
          {
            alias: "subtitles",
            requestId: "demo-one",
            status: "completed",
            text: "进度",
            answer: "已整理 3 段字幕，等待片尾确认。",
            ts: at - 320,
            updated: at - 310,
          },
        ],
      };
    case "tree":
      return { parent: find(x.id), nodes: agentTree.get(x.id) || [] };
    case "childRequestInfo":
      return { latest: spawned.get(x.id) || null };
    case "childPreview":
      return { prompt: "请在当前会话创建一个直属子代理。\n任务：" + x.job };
    case "childRequest": {
      const n = {
        ...find(x.id),
        id: "example-" + nowId(),
        name: x.job.slice(0, 18) || "会话助理",
        role: x.job,
        depth: 1,
      };
      agentTree.set(x.id, [n, ...(agentTree.get(x.id) || [])]);
      const result = { state: "created", requestId: x.requestId, child: n.id };
      spawned.set(x.id, result);
      return result;
    }
    case "childRequestStatus":
      return spawned.get(x.id) || { state: "unknown" };
    case "childHistory":
      return {
        items: [
          {
            type: "agentMessage",
            text: "已收到任务，等待主会话的下一步安排。",
            time: (at - 410) * 1000,
          },
          ...(inbox.get(x.child) || []).flatMap((m) => [
            { type: "userMessage", text: m.text },
            ...(m.answer ? [{ type: "agentMessage", text: m.answer }] : []),
          ]),
        ],
      };
    case "dmView":
    case "dmCancel":
    case "dmSend":
    case "dmNudge": {
      const box = inbox.get(x.child) || [];
      if (op === "dmSend") box.push({ ...x, status: "waiting", ts: t });
      if (op === "dmCancel")
        for (const m of box)
          if (m.requestId === x.requestId) m.status = "cancelled";
      if (op === "dmNudge")
        for (const m of box)
          if (m.status === "waiting")
            Object.assign(m, {
              status: "completed",
              answer: "演示回执 · 已收到留言。",
            });
      inbox.set(x.child, box);
      return { items: box };
    }
    case "simulate": {
      const rule = x.rules
        .split("\n")
        .map((s) => s.split("=>"))
        .find((a) => a[0].trim() === x.text.trim());
      return { message: rule?.[1]?.trim() || "未匹配本机短句，将按规则转交。" };
    }
    case "routeCreate":
    case "routeEdit":
    case "routeRemove":
    case "routeSwitch": {
      const i = routes.findIndex((v) => v.alias === x.alias);
      if (op === "routeRemove" && i >= 0) routes.splice(i, 1);
      if (op === "routeSwitch" && i >= 0) routes[i].enabled = x.enabled;
      if (op === "routeCreate" || op === "routeEdit") {
        const route = {
          ...x,
          parent: find(x.id),
          child: agentTree.get(x.id)?.find((v) => v.id === x.child),
          enabled: routes[i]?.enabled || false,
        };
        if (i < 0) routes.push(route);
        else routes.splice(i, 1, route);
      }
      return true;
    }
    case "bind":
      if (targets.some((v) => v.alias === x.alias))
        throw Error("这个别名已使用");
      targets.push({ ...find(x.id), alias: x.alias, scope: x.scope });
      return true;
    case "switch":
      agentEnabled = x.enabled;
      return true;
    case "remove": {
      const i = targets.findIndex((v) => v.alias === x.alias);
      if (i >= 0) targets.splice(i, 1);
      return true;
    }
    case "open":
      infoBox("已在演示中定位会话");
      goDemo("chat", x.id);
      return true;
    case "openUsage":
      goDemo("usage");
      return true;
    case "bridgeInfo":
    case "bridgeCheck":
      return simulatedPlugin(op === "bridgeCheck" && pluginState === "enabled");
    case "bridgePrepare":
    case "bridgeEnable":
      if (!x.confirmed || pluginState !== (op === "bridgePrepare" ? "missing" : "prepared"))
        throw Error("请重新核对插件步骤。");
      pluginState = op === "bridgePrepare" ? "prepared" : "enabled";
      return simulatedPlugin(pluginState === "enabled");
    case "bridgeFolder":
      infoBox("桌面版会打开插件文件夹。双击 Bridge.cmd 可以安装或检查插件。");
      return false;
    case "routeKey":
    case "key":
    case "rotate":
    case "web":
    case "subscriptionGuide":
    case "sourceLicense":
      infoBox("桌面版可执行这项操作。演示不访问外部服务或剪贴板");
      return false;
    default:
      throw Error("演示无法执行此系统操作。");
  }
}
const demoHost = {
  addEventListener: (_, fn) => {
    listener = fn;
  },
  postMessage(msg) {
    if (msg === "ready") {
      listener({ data: { navigation: firstRun ? "auto" : "activity", guide: firstRun } });
      return;
    }
    if (typeof msg !== "object") {
      if (["hide", "exit", "pin", "unpin"].includes(msg))
        infoBox("桌面版可收进托盘、置顶或退出。演示仍在本页运行");
      return;
    }
    const { id, ns, op, data } = msg;
    setTimeout(
      () => {
        try {
          const value = respond(ns, op, data || {});
          listener({ data: { id, value: structuredClone(value) } });
        } catch (e) {
          listener({ data: { id, error: e.message } });
        }
      },
      ["configure", "save", "send", "connect"].includes(op) ? 240 : 12,
    );
  },
};
