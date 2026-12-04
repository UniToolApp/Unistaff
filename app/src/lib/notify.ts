/** System notifications (Windows toast in the desktop app; the browser's notifications otherwise). */
import { useEffect } from "react";
import { call, isTauri } from "./engine";
import { useI18n, type Key } from "./i18n";
import { fmtDate, fmtMonth, fmtNum } from "./utils";

const ON = "unistaff.notify";
const SEEN = "unistaff.notify.seen";
export const notifyEnabled = () => localStorage.getItem(ON) !== "0";
export const setNotifyEnabled = (v: boolean) => localStorage.setItem(ON, v ? "1" : "0");

type Item = { key: string; code: string; page: string; id: number | null; params: Record<string, any> };

async function permitted(): Promise<boolean> {
  if (isTauri) {
    const n = await import("@tauri-apps/plugin-notification");
    if (await n.isPermissionGranted()) return true;
    return (await n.requestPermission()) === "granted";
  }
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  return (await Notification.requestPermission()) === "granted";
}

export async function sendNotification(title: string, body: string) {
  if (!(await permitted())) return false;
  if (isTauri) {
    const n = await import("@tauri-apps/plugin-notification");
    n.sendNotification({ title, body });
  } else new Notification(title, { body });
  return true;
}

/** Every 20 minutes: ask the engine what is due and show what has not been shown yet. */
export function useNotifier() {
  const { t, to, lang } = useI18n();
  useEffect(() => {
    let alive = true;
    const text = (it: Item) => {
      const p = it.params;
      return t(`ntf.${it.code}` as Key, {
        ...p, role: p.role ? to(p.role) : "", paper: p.paper ? to(p.paper) : "", total: p.total !== undefined ? fmtNum(p.total) : "",
        date: p.date ? fmtDate(p.date, lang) : "", month: p.month ? fmtMonth(p.month, lang) : "",
      });
    };
    const run = async () => {
      if (!notifyEnabled() || !alive) return;
      let items: Item[];
      try { items = await call<Item[]>("app.notifications"); } catch { return; }
      const seen: Record<string, number> = JSON.parse(localStorage.getItem(SEEN) || "{}");
      const fresh = items.filter((i) => !seen[i.key]);
      if (!fresh.length) return;
      const ok = fresh.length <= 3
        ? (await Promise.all(fresh.map((i) => sendNotification("UniStaff", text(i))))).every(Boolean)
        : await sendNotification(t("ntf.many", { n: fresh.length }), fresh.slice(0, 3).map(text).join("\n"));
      if (!ok) return;
      const now = Date.now();
      for (const i of fresh) seen[i.key] = now;
      // forget keys older than 120 days
      for (const [k, v] of Object.entries(seen)) if (now - v > 120 * 864e5) delete seen[k];
      localStorage.setItem(SEEN, JSON.stringify(seen));
    };
    const first = setTimeout(run, 6000);
    const id = setInterval(run, 20 * 60 * 1000);
    return () => { alive = false; clearTimeout(first); clearInterval(id); };
  }, [t, to, lang]);
}
