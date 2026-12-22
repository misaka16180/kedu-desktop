// The website and the verified demo share only appearance and page names.
// This is never injected in the native workbench or in the offline release.
(() => {
  "use strict";
  const el = document.documentElement;
  const picker = window.KeduAppearance;
  const embedded = window.parent !== window;
  const notify = (data) => {
    if (embedded && location.origin !== "null") window.parent.postMessage(data, location.origin);
  };
  const tour = document.getElementById("tour");
  el.toggleAttribute("data-embedded", embedded);
  const brand = document.createElement("a");
  brand.href = "./";
  brand.className = "site-back";
  brand.innerHTML = "Chat<span>Continue</span>";
  brand.title = "返回 ChatContinue 官网";
  if (!embedded) tour.prepend(brand);
  const downloads = tour.querySelector(".download");
  downloads.href = "./#download";
  if (embedded) {
    downloads.addEventListener("click", (e) => {
      e.preventDefault();
      notify({ keduDownload: true });
    });
  } else {
    const toolbar = document.createElement("button");
    toolbar.setAttribute("data-palette", "");
    toolbar.setAttribute("aria-label", "切换配色");
    tour.insertBefore(toolbar, downloads);
    const prompt = document.createElement("dialog");
    prompt.setAttribute("data-appearance", "");
    tour.after(prompt);
  }
  function sync(value) {
    const label = value === "dark" ? "深色模式" : "浅色模式";
    // Use the same switch as the preview to retain drafts, selection and scroll.
    document.querySelector('.railEnd button[aria-label="' + label + '"]')?.click();
  }
  let last = picker.value();
  window.addEventListener("kedu-appearance", (e) => {
    if (e.detail.value === last) return;
    last = e.detail.value;
    sync(last);
  });
  new MutationObserver(() => {
    const next = el.dataset.theme;
    if (last === next) return;
    last = next;
    picker.choose(next);
    notify({ keduChoice: next });
  }).observe(el, { attributes: true, attributeFilter: ["data-theme"] });
  if (!embedded) return;
  addEventListener("message", (e) => {
    if (e.source !== window.parent || e.origin !== location.origin || !e.data) return;
    const value = e.data.keduPalette;
    if (value && picker.current() !== value) picker.choose(value, false);
  });
  addEventListener(
    "keydown",
    (e) => {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !document.querySelector('[role="dialog"],dialog[open],.modal,.overlay')
      )
        notify({ keduCollapse: true });
    },
    true,
  );
  let view;
  function report() {
    const active = document.querySelector("nav [aria-current=page]")?.id?.slice(3);
    if (!active || active === view) return;
    if (!view) notify({ keduReady: true });
    view = active;
    notify({ keduView: view });
  }
  new MutationObserver(report).observe(document.getElementById("root"), {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-current"],
    childList: true,
  });
  report();
})();
