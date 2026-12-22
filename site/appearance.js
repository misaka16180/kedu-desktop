// The very first paint is dark unless the visitor already chose a preference.
(() => {
  "use strict";
  const root = document.documentElement;
  const key = "kedu.site.appearance.v1";
  const media = matchMedia("(prefers-color-scheme: dark)");
  const labels = { dark: "深色", light: "浅色", system: "跟随系统" };
  const valid = (v) => Object.hasOwn(labels, v);
  const embedded = window !== window.parent;
  function savedMode() {
    for (const name of ["localStorage", "sessionStorage"]) {
      try {
        const v = window[name].getItem(key);
        if (valid(v)) return v;
      } catch {}
    }
  }
  const initial = savedMode();
  let mode = initial || "dark";
  let button, panel;
  const icons = {
    light:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    dark: '<path d="M20.9 13a9 9 0 1 1-10-10A7.2 7.2 0 0 0 21 13Z"/>',
    system: '<rect x="3" y="4" width="18" height="13" rx="2.3"/><path d="M12 17v3m-4 0h8"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const icon = (name) =>
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">' +
    icons[name] +
    "</svg>";
  function apply() {
    const value = mode === "system" ? (media.matches ? "dark" : "light") : mode;
    root.dataset.theme = value;
    root.dataset.preference = mode;
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", value === "dark" ? "#111516" : "#f8faf5");
    if (button) {
      const title = "切换配色，当前" + labels[mode];
      button.title = title;
      button.setAttribute("aria-label", title);
      button.innerHTML = icon(value);
    }
    window.dispatchEvent(new CustomEvent("kedu-appearance", { detail: { mode, value } }));
  }
  function hide() {
    if (!panel?.open) return;
    panel.close();
    panel.replaceChildren();
    button.setAttribute("aria-expanded", "false");
    root.removeAttribute("data-choosing");
  }
  function choose(value, store = true) {
    if (!valid(value)) return;
    mode = value;
    if (store) {
      for (const name of ["localStorage", "sessionStorage"]) {
        try {
          window[name].setItem(key, mode);
          break;
        } catch {}
      }
    }
    hide();
    apply();
  }
  function sample(value, text) {
    return (
      '<button type="button" data-choice="' +
      value +
      '">' +
      '<span aria-hidden="true" class="kd-mini"><i></i><b></b><svg viewBox="0 0 106 19" preserveAspectRatio="none">' +
      '<path d="M1 15 14 13 22 14 33 8 42 10 52 5 64 8" fill="none"/><path d="m64 8 41 -6" stroke-dasharray="3 4" fill="none"/><circle cx="64" cy="8" r="1.8"/></svg></span>' +
      "<span>" +
      icon(value) +
      text +
      "</span></button>"
    );
  }
  function mount() {
    if (embedded) return;
    button = document.querySelector("[data-palette]");
    panel = document.querySelector("dialog[data-appearance]");
    if (!button || !panel) return;
    panel.id = "site-appearance";
    panel.setAttribute("aria-labelledby", "kd-theme-title");
    button.setAttribute("aria-controls", panel.id);
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    const close =
      '<button type="button" class="kd-dismiss" aria-label="关闭，保留当前配色" title="保留当前配色">' +
      icon("close") +
      "</button>";
    function position() {
      if (!panel.open || !panel.classList.contains("chooser-popup")) return;
      const r = button.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight) return hide();
      const width = document.documentElement.clientWidth;
      panel.style.top =
        Math.max(8, Math.min(r.bottom + 9, innerHeight - panel.offsetHeight - 8)) + "px";
      panel.style.right =
        Math.max(10, Math.min(width - panel.offsetWidth - 10, width - r.right)) + "px";
    }
    function welcome() {
      panel.className = "kd-question kd-float kd-welcome";
      panel.setAttribute("aria-describedby", "kd-hint");
      panel.innerHTML =
        '<strong id="kd-theme-title" tabindex="-1" autofocus>这个亮度合适吗？</strong>' +
        '<p id="kd-hint">选个舒服的背景，随时可以在右上角切换。</p>' +
        '<div class="kd-answers">' +
        sample("dark", "保留深色") +
        sample("light", "换成浅色") +
        "</div>" +
        close;
      root.setAttribute("data-choosing", "welcome");
      button.setAttribute("aria-expanded", "true");
      panel.showModal();
    }
    function menu() {
      if (panel.open) return hide();
      panel.className = "kd-question kd-float chooser-popup";
      panel.removeAttribute("aria-describedby");
      panel.innerHTML =
        '<strong id="kd-theme-title">页面配色</strong><div class="kd-choices">' +
        Object.keys(labels)
          .map(
            (v) =>
              '<button type="button" data-choice="' +
              v +
              '" aria-pressed="' +
              (v === mode) +
              '">' +
              icon(v) +
              labels[v] +
              "</button>",
          )
          .join("") +
        "</div>" +
        close;
      root.setAttribute("data-choosing", "menu");
      button.setAttribute("aria-expanded", "true");
      panel.show();
      position();
      panel.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    }
    function dismiss() {
      if (root.dataset.choosing === "welcome") choose("dark");
      else hide();
    }
    button.addEventListener("click", menu);
    panel.addEventListener("cancel", (e) => {
      e.preventDefault();
      dismiss();
    });
    panel.addEventListener("click", (e) => {
      const el = e.target.closest("button");
      if (el) return el.dataset.choice ? choose(el.dataset.choice) : dismiss();
      if (e.target !== panel) return;
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dismiss();
    });
    function outside(e) {
      if (root.dataset.choosing !== "menu") return;
      if (!panel.contains(e.target) && !button.contains(e.target)) hide();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && root.dataset.choosing === "menu") {
        e.preventDefault();
        hide();
      }
    });
    addEventListener("resize", position);
    // Opening the dialog can itself produce a scroll event in Chromium.
    addEventListener("scroll", position, { passive: true });
    addEventListener("blur", () => {
      if (root.dataset.choosing === "menu" && document.activeElement?.tagName === "IFRAME") hide();
    });
    apply();
    if (!initial && !savedMode()) welcome();
  }
  apply();
  window.KeduAppearance = Object.freeze({
    choose,
    current: () => mode,
    value: () => root.dataset.theme,
  });
  media.addEventListener("change", () => {
    if (mode === "system") apply();
  });
  addEventListener("storage", (e) => {
    if (e.key === key && valid(e.newValue)) choose(e.newValue, false);
  });
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    const saved = savedMode();
    if (saved) choose(saved, false);
  });
  document.addEventListener("DOMContentLoaded", mount, { once: true });
})();
