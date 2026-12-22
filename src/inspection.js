import { useLayoutEffect, useRef } from "react";

// A single non-interactive inspector for text, table cells, help icons and
// time bins. Keep the work out of the chart's render tree. A native title
// would display later and could linger over a different cell.
export function TipLayer() {
  const refresh = useRef(null);
  useLayoutEffect(() => {
    const doc = document,
      tip = doc.createElement("div");
    tip.className = "tooltip";
    tip.id = "kedu-hover-detail";
    tip.setAttribute("role", "tooltip");
    const heading = doc.createElement("strong"),
      text = doc.createElement("span");
    tip.append(heading, text);
    let owner,
      keyboard = false;
    function hide() {
      if (!owner) return;
      if (owner.getAttribute("aria-describedby") === tip.id)
        owner.removeAttribute("aria-describedby");
      owner = null;
      tip.remove();
    }
    const get = (node) => node?.closest?.("[data-help],[data-clipped]");
    function present(target, byKey, force = false) {
      if (
        !target?.isConnected ||
        (target.hasAttribute("data-clipped") &&
          target.scrollWidth <= target.clientWidth + 1 &&
          target.scrollHeight <= target.clientHeight + 1)
      )
        return hide();
      const label = target.dataset.help || target.dataset.clipped;
      if (!label || target.matches(":disabled")) return hide();
      const top = target.dataset.caption || "";
      if (
        target === owner &&
        !force &&
        top === heading.textContent &&
        label === text.textContent
      )
        return;
      if (target !== owner) hide();
      const dialog = target.closest("dialog[open]");
      const area = dialog || doc.body;
      if (!dialog && doc.querySelector("dialog[open]")) return hide();
      const r = target.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight)
        return hide();
      owner = target;
      keyboard = byKey;
      if (!owner.hasAttribute("aria-describedby"))
        owner.setAttribute("aria-describedby", tip.id);
      tip.classList.toggle("binHint", !!top);
      heading.hidden = !top;
      heading.textContent = top;
      text.textContent = label;
      if (tip.parentElement !== area) area.append(tip);
      const gap = 8,
        margin = 8;
      const w = tip.offsetWidth,
        h = tip.offsetHeight;
      const center = r.left + r.width / 2;
      const cap = (n, size, max) =>
        Math.round(Math.max(margin, Math.min(max - margin - size, n)));
      let x = cap(center - w / 2, w, innerWidth);
      let y =
        (top || r.bottom + gap + h > innerHeight - margin) &&
        r.top >= h + gap + margin
          ? r.top - h - gap
          : r.bottom + gap;
      if (
        y + h > innerHeight - margin &&
        r.right + gap + w < innerWidth - margin
      ) {
        x = Math.round(r.right + gap);
        y = r.top + (r.height - h) / 2;
      }
      tip.style.transform =
        "translate(" + x + "px," + cap(y, h, innerHeight) + "px)";
    }
    function over(e) {
      if (e.pointerType === "touch") return;
      const t = get(e.target);
      if (t !== owner) present(t, false);
    }
    function out(e) {
      if (
        owner &&
        !owner.contains(
          e.relatedTarget instanceof Node ? e.relatedTarget : null,
        )
      )
        hide();
    }
    function focus(e) {
      if (e.target.matches?.(":focus-visible")) present(get(e.target), true);
    }
    function blur(e) {
      if (keyboard && owner?.contains(e.target)) hide();
    }
    const events = {
      pointerover: over,
      pointerout: out,
      pointercancel: hide,
      pointerdown: hide,
      focusin: focus,
      focusout: blur,
      scroll: hide,
      keydown: hide,
      visibilitychange: hide,
    };
    for (const [type, fn] of Object.entries(events))
      doc.addEventListener(type, fn, true);
    window.addEventListener("blur", hide);
    window.addEventListener("resize", hide);
    refresh.current = () => {
      if (owner) present(owner, keyboard, true);
    };
    return () => {
      refresh.current = null;
      hide();
      for (const [type, fn] of Object.entries(events))
        doc.removeEventListener(type, fn, true);
      window.removeEventListener("blur", hide);
      window.removeEventListener("resize", hide);
    };
  }, []);
  useLayoutEffect(() => {
    refresh.current?.();
  });
  return null;
}

// The live cursor is transient. Only a click or Enter commits a selection.
// Changing bins updates the two labels and just the affected outlines,
// leaving the 199 controls, the pinned detail and the rest of the app alone.
export function useTimeCursor({ pin, grid, hours, weekly, labels, values }) {
  const surface = useRef(null),
    last = useRef(null);
  useLayoutEffect(() => {
    const root = surface.current;
    if (!root) return;
    const buttons = [...root.querySelectorAll("[data-index]")];
    const info = root.querySelector(".timeReadout"),
      amount = root.querySelector(".timeAmount");
    const hourLabel = root.querySelector(".hourSummary .cap small");
    const dayLabel = root.querySelector(".weekSummary .cap small");
    const weeks = [...root.querySelectorAll(".heatGrid .weekLabel")];
    const hoursAxis = [...root.querySelectorAll(".heatGrid .hourLabel")];
    const bucket = (n) =>
      n == null || n < 0 ? -1 : n < 168 ? 0 : n < 192 ? 1 : 2;
    const main = (i) => i ?? pin ?? grid.top;
    function mark(i, on) {
      if (i < 0 || i == null) return;
      const hour = i < 168 ? i % 24 : i < 192 ? i - 168 : -1;
      const day = i < 168 ? Math.floor(i / 24) : i >= 192 ? i - 192 : -1;
      if (day >= 0) weeks[day]?.classList.toggle("lit", on);
      if (hour >= 0) hoursAxis[hour]?.classList.toggle("lit", on);
      if (i < 168) buttons[i].classList.toggle("chosen", on);
      else if (i < 192)
        for (let k = hour; k < 168; k += 24)
          buttons[k].classList.toggle("chosen", on);
      else
        for (let k = day * 24; k < day * 24 + 24; k++)
          buttons[k].classList.toggle("chosen", on);
    }
    let current = null,
      ready = false;
    function caption(area, peak, elm, preview) {
      const n =
        bucket(preview) === area ? preview : bucket(pin) === area ? pin : peak;
      const title =
        n < 0
          ? "暂无记录"
          : (n === pin ? "已选 " : n === preview ? "" : "峰值 ") +
            labels[n] +
            " · " +
            values[n];
      if (elm.textContent !== title) elm.textContent = title;
    }
    function show(i) {
      if (ready && i === last.current) return;
      const n = main(i);
      if (current !== n) {
        mark(current, false);
        mark(n, true);
        current = n;
      }
      last.current = i;
      ready = true;
      info.textContent =
        n < 0
          ? "所选范围没有可用读数"
          : (i == null && pin == null
              ? "峰值 · "
              : n === pin
                ? "已选 · "
                : "") + labels[n];
      amount.textContent = values[n] || "—";
      caption(1, hours.top, hourLabel, i);
      caption(2, weekly.top, dayLabel, i);
    }
    const getIndex = (node) => {
      const b = node?.closest?.("[data-index]");
      return b && root.contains(b) ? +b.dataset.index : null;
    };
    function over(e) {
      show(getIndex(e.target));
    }
    function out(e) {
      if (getIndex(e.relatedTarget) == null) show(null);
    }
    function focus(e) {
      if (e.target.matches?.(":focus-visible")) over(e);
    }
    const reset = () => show(null);
    const events = {
      pointerover: over,
      pointerout: out,
      pointercancel: reset,
      focusin: focus,
      focusout: out,
      keydown: (e) => {
        if (e.key === "Escape") reset();
      },
    };
    for (const [name, fn] of Object.entries(events))
      root.addEventListener(name, fn);
    window.addEventListener("blur", reset);
    show(last.current);
    return () => {
      mark(current, false);
      for (const [name, fn] of Object.entries(events))
        root.removeEventListener(name, fn);
      window.removeEventListener("blur", reset);
    };
  }, [pin, grid, hours, weekly, labels, values]);
  return surface;
}
