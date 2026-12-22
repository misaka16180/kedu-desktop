// Run before the first paint. Never store demo data or a user's files here.
(() => {
  "use strict";
  const root = document.documentElement;
  const key = "kedu.site.appearance.v1";
  const media = matchMedia("(prefers-color-scheme: dark)");
  const options = { system: "跟随系统", light: "浅色", dark: "深色" };
  const valid = (v) => Object.hasOwn(options, v);
  const embedded = window !== window.parent;
  let initial;
  try {
    initial = window.localStorage.getItem(key);
  } catch {}
  let mode = valid(initial) ? initial : "system";
  let asked = valid(initial);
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
      const title = "切换配色，当前" + options[mode];
      button.title = title;
      button.setAttribute("aria-label", title);
      button.innerHTML = icon(value);
      panel.querySelectorAll("[data-choice]").forEach((el) => {
        el.setAttribute("aria-pressed", String(el.dataset.choice === mode));
      });
    }
    window.dispatchEvent(new CustomEvent("kedu-appearance", { detail: { mode, value } }));
  }
  function show(open) {
    if (!button) return;
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    root.toggleAttribute("data-choosing", open);
  }
  function choose(value, store = true) {
    if (!valid(value)) return;
    mode = value;
    asked = true;
    if (store) {
      try {
        window.localStorage.setItem(key, mode);
      } catch {}
    }
    show(false);
    apply();
  }
  function mount() {
    button = document.querySelector("[data-palette]");
    panel = document.querySelector("[data-appearance]");
    if (!button || !panel || embedded) {
      button = null;
      return;
    }
    panel.id = "site-appearance";
    panel.className = "kd-question";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "页面配色");
    panel.innerHTML =
      '<span>哪种配色看着更舒服？</span><div class="kd-choices">' +
      ["light", "dark", "system"]
        .map(
          (v) =>
            '<button type="button" data-choice="' + v + '">' + icon(v) + options[v] + "</button>",
        )
        .join("") +
      '</div><button type="button" class="kd-dismiss" aria-label="收起，保留当前配色" title="保留当前配色">' +
      icon("close") +
      "</button>";
    const inline = document.querySelector(".mobile-preference");
    const compact = matchMedia("(max-width: 1140px)");
    function position() {
      if (!inline) return;
      if (compact.matches && !panel.classList.contains("chooser-popup")) inline.append(panel);
      else document.querySelector(".bar .brand").after(panel);
    }
    position();
    compact.addEventListener("change", position);
    if (inline) {
      document.addEventListener("pointerdown", (e) => {
        if (panel.hidden || !panel.classList.contains("chooser-popup")) return;
        if (!panel.contains(e.target) && !button.contains(e.target)) choose(mode);
      });
      document.addEventListener("focusin", (e) => {
        if (panel.hidden || !panel.classList.contains("chooser-popup")) return;
        if (!panel.contains(e.target) && !button.contains(e.target)) choose(mode);
      });
    }
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => {
      if (!panel.hidden && (!inline || !compact.matches || panel.classList.contains("chooser-popup")))
        return choose(mode);
      if (inline) {
        panel.classList.add("chooser-popup");
        position();
        document.getElementById("navigation")?.classList.remove("menu-open");
        const toggle = document.getElementById("nav-toggle");
        toggle?.setAttribute("aria-expanded", "false");
        toggle?.setAttribute("aria-label", "展开导航");
      }
      show(true);
      if (button.matches(":focus-visible"))
        panel.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    panel.addEventListener("click", (e) => {
      const el = e.target.closest("button");
      if (!el) return;
      choose(el.dataset.choice || mode);
      if (e.detail === 0) button.focus({ preventScroll: true });
    });
    document.addEventListener("keydown", (e) => {
      if (
        e.key === "Escape" &&
        !panel.hidden &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open]")
      ) {
        const restore = panel.contains(document.activeElement);
        choose(mode);
        if (restore) button.focus({ preventScroll: true });
      }
    });
    show(!asked);
    apply();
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
    if (e.key === key && valid(e.newValue) && (!asked || mode !== e.newValue))
      choose(e.newValue, false);
  });
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    try {
      const saved = window.localStorage.getItem(key);
      if (valid(saved)) choose(saved, false);
    } catch {}
  });
  document.addEventListener("DOMContentLoaded", mount, { once: true });
})();
