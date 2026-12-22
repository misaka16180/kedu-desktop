(() => {
  const root = document.getElementById("kedu-scenario");
  if (!root) return;
  const modes = root.querySelectorAll("[aria-pressed]");
  const rows = root.querySelectorAll("li");
  const status = root.querySelector('[role="status"]');
  const play = root.querySelector("[data-play]");
  let network = false;
  let timer;

  function show(step) {
    const times = network
      ? ["14:08:00", "14:09:35", "14:09:36", "14:09:40"]
      : ["14:08:00", "14:30:35", "14:30:36", "14:30:40"];
    const waiting = network ? "等待客户端重连，至少 90 秒" : "示例门槛：短期和每周余量均高于 5%";
    const ready = network ? "已等 95 秒，无新轮次，额度达标" : "重新核对：短期剩 62%，每周剩 78%";
    const labels = [
      network ? "网络中断，本轮已确认失败" : "短期额度（5 小时周期）用尽",
      step ? ready : waiting,
      step >= 2 ? "仅发一次「继续」，已入队" : "向原会话发送一次「继续」",
      step === 3 ? "原会话已开始新轮次" : "检查是否有新轮次",
    ];
    rows.forEach((row, i) => {
      row.dataset.state = i <= step ? "done" : i === step + 1 ? "current" : "future";
      const stamp = row.firstElementChild;
      stamp.textContent = i <= step ? times[i] : i === step + 1 ? "等待中" : "—";
      row.replaceChildren(stamp, labels[i]);
    });
    status.textContent = [
      network ? "等待重连" : "等待额度恢复",
      "符合续跑条件",
      "已入队，等待启动",
      "新轮次已开始",
    ][step];
    const running = step === 1 || step === 2;
    play.setAttribute("aria-disabled", String(running));
    play.textContent = running ? "演示中…" : step ? "重新演示" : network ? "模拟等待结束" : "模拟额度恢复";
  }

  modes.forEach((button, i) => button.addEventListener("click", () => {
    if (network === Boolean(i)) return;
    clearTimeout(timer);
    network = Boolean(i);
    modes.forEach((item, j) => item.setAttribute("aria-pressed", String(i === j)));
    show(0);
  }));

  play.addEventListener("click", () => {
    if (play.getAttribute("aria-disabled") === "true") return;
    show(1);
    timer = setTimeout(() => {
      show(2);
      timer = setTimeout(() => show(3), 1800);
    }, 1200);
  });
})();
