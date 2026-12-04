/** Optional PIN lock: lock now, and lock by itself after a quiet spell. */
import { useEffect } from "react";
import { call } from "./engine";
import { useSession } from "./session";

export function useLock() {
  const { refresh } = useSession();
  return async () => { await call("lock.lock"); await refresh(); };
}

export function useIdleLock() {
  const { pin, refresh } = useSession();
  useEffect(() => {
    if (!pin) return;
    let minutes = 0;
    let last = Date.now();
    void call<any>("lock.status").then((s) => { minutes = s.idleMinutes || 0; }).catch(() => undefined);
    const touch = () => { last = Date.now(); };
    const evs = ["pointerdown", "pointermove", "keydown", "wheel"] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const id = setInterval(() => {
      if (minutes > 0 && Date.now() - last > minutes * 60_000) void call("lock.lock").then(refresh).catch(() => undefined);
    }, 15_000);
    return () => { evs.forEach((e) => window.removeEventListener(e, touch)); clearInterval(id); };
  }, [pin, refresh]);
}
