import { useEffect, useRef, useState } from "react";
import { events, now } from "./core";

const pages = new Set([
  "home",
  "mini",
  "realtime",
  "requests",
  "hours",
  "sessions",
  "models",
  "activity",
  "auto",
  "plan",
  "jobs",
  "usage",
]);
const quotaPages = new Set([
  "home",
  "mini",
  "realtime",
  "requests",
  "hours",
  "sessions",
  "models",
  "activity",
  "auto",
  "plan",
  "usage",
]);

// One clock per independent data source. Navigation, visibility and native
// events shorten the next wait. No idle tick is allowed to queue behind itself.
export function useLiveSync({
  page,
  hidden,
  period,
  scope,
  blocked,
  actions,
  liveRef,
}) {
  const [state, set] = useState({});
  const engine = useRef();
  const env = useRef();
  env.current = { page, hidden, period, scope, blocked };
  useEffect(() => {
    let closed = false;
    const visible = () => !closed && !env.current.hidden && !document.hidden;
    const publish = (patch) => !closed && set((old) => ({ ...old, ...patch }));
    function lane(name, enabled, run, interval, backoff) {
      let timer,
        due = 0,
        running = false,
        errors = 0,
        pending = false;
      function schedule(delay) {
        if (closed) return;
        clearTimeout(timer);
        due = Date.now() + delay;
        publish({
          [name + "Due"]: Math.ceil(due / 1000),
          [name + "Errors"]: errors,
        });
        if (visible() && enabled())
          timer = setTimeout(start, Math.max(0, delay));
      }
      async function start() {
        if (!visible() || !enabled() || running) return;
        running = true;
        pending = false;
        const started = Date.now(),
          key = env.current.scope;
        publish({ [name + "Busy"]: true });
        try {
          const success = await run();
          if (success !== undefined) errors = success ? 0 : errors + 1;
        } catch {
          errors++;
        } finally {
          running = false;
          publish({ [name + "Busy"]: false });
          if (name === "meter" && key !== env.current.scope) errors = 0;
          const ms = errors
            ? backoff[Math.min(errors - 1, backoff.length - 1)]
            : Math.max(1000, interval() - (Date.now() - started));
          schedule(pending ? 300 : ms);
        }
      }
      return {
        wake(delay = 0) {
          if (!visible() || !enabled()) return;
          if (running) pending = true;
          else schedule(delay);
        },
        resume(force = false) {
          clearTimeout(timer);
          if (!visible() || !enabled() || running) return;
          const recent =
            name === "local" &&
            pages.has(env.current.page) &&
            liveRef.current?.at;
          schedule(
            force
              ? 0
              : Math.max(
                  0,
                  (!errors && recent ? recent * 1000 + interval() : due) -
                    Date.now(),
                ),
          );
        },
        close() {
          clearTimeout(timer);
        },
      };
    }
    const local = lane(
      "local",
      () => !env.current.blocked,
      async () => {
        const p = env.current.page;
        if (!pages.has(p)) {
          await actions.current.status();
          return true;
        }
        return await actions.current.refresh(p, {
          silent: true,
          manual: false,
        });
      },
      () =>
        env.current.page === "settings"
          ? 5000
          : env.current.page === "jobs"
            ? 8000
            : 12000,
      [5000, 10000, 20000, 30000],
    );
    const meter = lane(
      "meter",
      () =>
        quotaPages.has(env.current.page) &&
        !!env.current.scope &&
        liveRef.current?.quota?.unavailable !== "api",
      async () => actions.current.readMeter(),
      () => {
        const q = liveRef.current?.quota;
        const remain =
          Math.min(...["short", "week"].map((k) => q?.[k]?.reset || Infinity)) -
          now();
        return (
          1000 *
          Math.min(env.current.period, remain > 0 ? remain + 2 : Infinity)
        );
      },
      [15000, 30000, 60000, 120000],
    );
    const wake = () => {
      local.resume(true);
      meter.resume(!!liveRef.current?.sampling?.error);
    };
    function hostEvent({ detail }) {
      if (detail.changed) local.wake(300);
      if (detail.sampleReady) {
        if (detail.success) meter.wake();
        else {
          local.wake(300);
          actions.current.sampleFailure(detail);
        }
      }
    }
    engine.current = { local, meter };
    events.addEventListener("host", hostEvent);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      closed = true;
      local.close();
      meter.close();
      events.removeEventListener("host", hostEvent);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, []);
  useEffect(() => {
    engine.current.local.resume();
  }, [hidden, blocked, page, scope]);
  useEffect(() => {
    engine.current.meter.resume(true);
  }, [hidden, page, scope, period]);
  return [state, engine];
}
