(() => {
  const routes = {
    "KEDU.exe": ["win-4", "查看如何打开 KEDU.exe"],
    "BridgeDesk.exe": [
      "win-4",
      "查看主程序位置",
      "这是窗口组件，请勿单独运行。主程序是 KEDU.exe。",
    ],
    "Build-KEDU.bat": ["build-3", "查看源码构建步骤"],
  };

  function mount(el, onResult) {
    const mode = el.dataset.verify;
    const home = mode === "home";
    const download = home ? "#download" : "#" + mode + "-1";
    el.innerHTML = `
      <label class="verify-picker">
        <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M3 18V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0-8h18"/></svg>选择文件核对
        <input id="file" type="file" accept=".zip,.exe,.bat,.html" aria-describedby="verify-hint">
      </label>
      <div id="verify-hint">文件只在本机读取，不会上传。</div>
      <div role="status" aria-atomic="true">
        <div id="status"></div>
        <a id="next-action" hidden></a>
      </div>
      <details hidden><summary>查看完整 SHA-256</summary><code></code></details>`;
    if (home)
      el.querySelector("#verify-hint").append(
        document.createElement("br"),
        "还可单独核对 KEDU.exe、BridgeDesk.exe 和 Build-KEDU.bat。",
      );
    const input = el.querySelector("#file");
    const status = el.querySelector("#status");
    const next = el.querySelector("#next-action");
    const details = el.querySelector("details");
    let serial = 0;

    function show(title, note = "", href = "", label = "", state = "warn") {
      status.dataset.state = state;
      el.setAttribute("aria-busy", String(state === "busy"));
      const heading = document.createElement("strong");
      heading.textContent = title;
      status.replaceChildren(heading, note);
      // The guide already has a primary action in its step navigator.
      next.hidden = !href || (!home && state === "match");
      next.textContent = label;
      if (href) next.href = href;
      else next.removeAttribute("href");
      if (el.isConnected) onResult?.(state, href);
    }

    input.addEventListener("change", async () => {
      const id = ++serial;
      const file = input.files[0];
      input.value = "";
      details.hidden = true;
      details.open = false;
      const code = details.querySelector("code");
      code.textContent = "";
      if (!file) return show("等待选择文件。", "", "", "", "idle");
      if (!file.size) return show("文件为空，请重新选择。");
      if (file.size > 32 * 1024 * 1024) return show("文件超过 32 MiB，请重新选择。");
      if (!/\.(zip|exe|bat|html)$/i.test(file.name)) return show("不支持此文件类型，请重新选择。");
      if (!window.KEDU_SUMS || !window.KEDU_PARTS) {
        return show("发布清单未加载", "暂时无法核对，请刷新页面后重试。");
      }

      show("正在本机核对…", file.name, "", "", "busy");
      let hash;
      try {
        const bytes = await file.arrayBuffer();
        if (id !== serial) return;
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      } catch {
        if (id === serial)
          show(
            "核对未完成",
            "请重新选择文件，或按指南用 PowerShell 手动核对。",
            "https://github.com/misaka16180/kedu-desktop/blob/main/docs/windows.md#verify",
            "查看手动核对步骤",
          );
        return;
      }
      if (id !== serial) return;
      code.textContent = hash;
      details.hidden = false;
      const files = { ...window.KEDU_SUMS, ...window.KEDU_PARTS };
      const match = Object.keys(files).find((name) => files[name] === hash);
      if (!match) {
        return show(
          "校验不一致，先不要运行",
          "请核对版本和来源。自行构建的程序可能与发布版不同。",
          download,
          "返回下载",
        );
      }

      const ext = match.slice(match.lastIndexOf(".")).toLowerCase();
      const name = file.name.toLowerCase();
      if (
        !name.endsWith(ext) ||
        (ext !== ".zip" && ext !== ".html" && name !== match.toLowerCase())
      ) {
        return show(
          name.endsWith(ext) ? "程序文件名不符" : "扩展名不符",
          "所选文件 " + file.name + " 的内容匹配 " + match + "。请勿运行，请重新选择原始文件。",
        );
      }
      if (ext === ".html") {
        if (!home) return show("这是网页演示文件", "请改选下载的 ZIP。", download, "返回下载");
        return show(
          "校验一致 · " + match,
          "这是旧版 HTML 演示文件，仅含示例数据。",
          "#try",
          "查看在线体验",
          "match",
        );
      }
      if (match.endsWith("-Codex-Bridge.zip")) {
        const guide = "https://github.com/misaka16180/kedu-desktop/tree/main/codex-plugin";
        if (!home)
          return show(
            "这是 Codex 桥接插件",
            "此步骤需要刻度工作台的 ZIP。已有工作台时可以直接查看插件安装说明。",
            guide,
            "插件安装说明",
          );
        return show(
          "校验一致 · " + match,
          "双击 Bridge.cmd，选同版 KEDU.exe。输入 1 准备，再到 Codex 手动安装。",
          guide,
          "查看插件安装说明",
          "match",
        );
      }
      const route =
        routes[match] ||
        (/Source\.zip$/i.test(match)
          ? ["build-3", "查看源码解压与构建步骤"]
          : /Windows-x64\.zip$/i.test(match) && ["win-3", "查看 Windows 包解压步骤"]);
      if (!route) return show("校验一致 · " + match, "请核对文件用途后再继续。");
      const [step, label, note] = route;
      const build = step.startsWith("build");
      if (!home && mode !== (build ? "build" : "win")) {
        return show(
          "选中了另一种版本 · " + match,
          build
            ? "这是源码构建文件。当前步骤需要 Windows 免安装包，请重新选择。"
            : "这是 Windows 免安装版文件。当前步骤需要源码包，请重新选择。",
          download,
          "返回下载",
        );
      }
      show("校验一致 · " + match, note, (home ? "guide.html#" : "#") + step, label, "match");
    });
  }

  window.KeduVerify = { mount };
})();
