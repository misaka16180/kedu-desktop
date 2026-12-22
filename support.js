// Only the download page and the guide use this note. All links retain their
// original targets. No click redirects, analytics, or requests to the mirrors.
(() => {
  "use strict";
  if (window.parent !== window) return;
  const key = "kedu.site.support.v1";
  const root = document.documentElement;
  const dialog = document.createElement("dialog");
  const heart =
    '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20.5 3.8 12.4C-1 7.1 6 0 11 5.3l1 1.1 1-1.1C18 0 25 7.1 20.2 12.4Z"/></svg>';
  dialog.id = "kd-support";
  dialog.className = "kd-float kd-note";
  dialog.setAttribute("aria-labelledby", "kd-letter");
  dialog.setAttribute("aria-describedby", "kd-intro kd-reward kd-signoff");
  dialog.innerHTML =
    '<div class="kd-heading">' +
    heart +
    '<strong tabindex="-1" autofocus id="kd-letter">作者有话说</strong></div>' +
    '<div id="kd-intro">' +
    '<p>最初做 ChatContinue，<span>只是想睡个好觉。</span>哪怕 Codex <span>半夜才恢复额度，</span>我也不用爬起来发那句<span>「继续」。</span></p>' +
    '<p>折腾了好几版，<span>终于把 ChatContinue 开源了。</span><span>希望你也能睡个好觉。</span></p></div>' +
    '<p id="kd-reward">如果你也用夸克，欢迎转存后下载。每位用户的有效转存，可能为我带来<strong>约 0.3 元</strong>推广收益。</p>' +
    '<p id="kd-signoff">你的支持，是我持续更新的最大动力。</p>' +
    '<div class="kd-links" role="group" aria-label="任选一个渠道下载"></div>' +
    '<button type="button" class="kd-dismiss" aria-label="关闭作者留言" title="关闭，不再自动提醒"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
  document.body.append(dialog);
  const links = dialog.querySelector(".kd-links");
  let trigger,
    timer,
    scrollTimer,
    shown = false;
  function seen() {
    if (shown) return true;
    for (const name of ["localStorage", "sessionStorage"]) {
      try {
        if (window[name].getItem(key) === "seen") return true;
      } catch {}
    }
    return false;
  }
  function remember() {
    shown = true;
    removeEventListener("scroll", afterScroll);
    for (const name of ["localStorage", "sessionStorage"]) {
      try {
        window[name].setItem(key, "seen");
        break;
      } catch {}
    }
  }
  // Keep the two versions and their mirrors paired even on a deep-linked guide step.
  function row(group) {
    const zip = group.querySelector("a:not([rel~=sponsored])");
    const mirror = group.querySelector("a[rel~=sponsored]");
    const title = zip.href.endsWith("Source.zip") ? "源码版" : "Windows 免安装版";
    const line = document.createElement("div");
    const label = document.createElement("span");
    label.textContent = title;
    line.append(label);
    for (const [src, name, icon] of [
      [mirror, "夸克网盘", "↗"],
      [zip, "GitHub", "↓"],
    ]) {
      const link = src.cloneNode(false);
      link.className = "";
      link.textContent = name + " " + icon;
      link.setAttribute("aria-label", name + "下载" + title);
      if (src === mirror) link.setAttribute("aria-describedby", "kd-reward");
      line.append(link);
    }
    return line;
  }
  function open() {
    if (
      !trigger?.isConnected ||
      document.hidden ||
      root.hasAttribute("data-choosing") ||
      document.querySelector("dialog[open],#stage.wide,#navigation.menu-open")
    )
      return;
    links.replaceChildren(
      ...Array.from(document.querySelectorAll(".choice-actions,.sources"), row),
    );
    dialog.showModal();
    remember();
  }
  function close() {
    clearTimeout(timer);
    clearTimeout(scrollTimer);
    if (dialog.open) dialog.close();
  }
  // A visitor may scroll straight to the files without using a navigation link.
  // Wait for scrolling to stop and both the disclosure and buttons to be visible.
  const firstRow = document.querySelector(".choice-actions");
  function afterScroll() {
    clearTimeout(scrollTimer);
    if (location.hash === "#download" || root.hasAttribute("data-choosing")) return;
    scrollTimer = setTimeout(() => {
      if (
        seen() ||
        !trigger?.isConnected ||
        document.activeElement?.closest("#download") ||
        document.querySelector(".choice-actions a:hover")
      )
        return;
      if (
        trigger.getBoundingClientRect().top >=
          document.querySelector(".mast").getBoundingClientRect().bottom &&
        firstRow.getBoundingClientRect().bottom < innerHeight
      )
        open();
    }, 900);
  }
  function onRoute() {
    close();
    trigger = document.querySelector("[data-support]");
    if (!trigger) return;
    trigger.setAttribute("aria-controls", dialog.id);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.innerHTML = heart + "作者有话说";
    trigger.hidden = false;
    trigger.onclick = open;
    // Don't greet someone twice in a row, or interrupt a quick scroll past
    // the links. Only open on a visit to the download section or guide step.
    if (seen() || root.hasAttribute("data-choosing")) return;
    if (location.hash === "#download" || document.querySelector(".sources")) {
      timer = setTimeout(() => {
        if (seen() || document.activeElement?.closest(".sources,.choice-actions")) return;
        const r = trigger.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) open();
      }, 220);
    }
  }
  dialog.addEventListener("close", () => {
    if (!dialog.open) links.replaceChildren();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target.closest("button,a")) return close();
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      close();
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest(".choice-actions a,.sources a") && !seen()) remember();
    if (e.target.closest('a[href="#download"]') && location.hash === "#download") onRoute();
  });
  addEventListener("storage", (e) => {
    if (e.key === key && e.newValue === "seen") {
      shown = true;
      removeEventListener("scroll", afterScroll);
      close();
    }
  });
  if (firstRow && !seen()) addEventListener("scroll", afterScroll, { passive: true });
  addEventListener("hashchange", onRoute);
  addEventListener("pagehide", close);
  document.addEventListener("DOMContentLoaded", onRoute, { once: true });
})();
