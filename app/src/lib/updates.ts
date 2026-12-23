import { useEffect, useState } from "react";
import { call } from "./engine";

const LAST = "unistaff.updates.last";
export const AUTO = "unistaff.updates.auto";
export const autoEnabled = () => localStorage.getItem(AUTO) !== "0";

let state: { available: boolean; version?: string } = { available: false };
const subs = new Set<() => void>();
export function setUpdateState(s: typeof state) { state = s; subs.forEach((f) => f()); }
export function useUpdateState() {
  const [, f] = useState(0);
  useEffect(() => { const s = () => f((x) => x + 1); subs.add(s); return () => void subs.delete(s); }, []);
  return state;
}

/** Keep the answer of a check for the next hours and show it in the bar. */
export function rememberCheck(r: any) {
  const s = { available: !!r.available, version: r.latest?.version, current: r.current };
  localStorage.setItem(LAST, String(Date.now()));
  localStorage.setItem(LAST + ".v", JSON.stringify(s));
  setUpdateState(s);
}

/** Auto check: 4 s after start, at most every 6 hours, can be turned off. */
export function useAutoUpdateCheck() {
  useEffect(() => {
    if (!autoEnabled()) return;
    const tm = setTimeout(async () => {
      const last = Number(localStorage.getItem(LAST) || 0);
      try {
        const cached = JSON.parse(localStorage.getItem(LAST + ".v") || "null");
        const { version } = await call<{ version: string }>("app.info");
        // the saved answer is for the version that asked: after an update it no longer holds
        if (cached?.current === version && Date.now() - last < 6 * 3600 * 1000) { setUpdateState(cached); return; }
        rememberCheck(await call("updates.check", {}));
      } catch { /* offline: try next time */ }
    }, 4000);
    return () => clearTimeout(tm);
  }, []);
}
