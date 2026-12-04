import { Delete, Lock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "../../lib/engine";
import { errorText, useI18n } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { cn } from "../../lib/utils";

/** Full-window PIN pad shown while the optional lock is on. */
export function LockScreen() {
  const { t } = useI18n();
  const { refresh } = useSession();
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => { void call<any>("lock.status").then((s) => setWait(s.wait || 0)).catch(() => undefined); }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const submit = useCallback(async (p: string) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      await call("lock.unlock", { pin: p });
      await refresh();
    } catch (e: any) {
      setPin(""); setShake((x) => x + 1);
      if (e?.data?.wait) setWait(e.data.wait);
      setErr(e?.code === "wrong_pin" ? (e.data?.left ? t("lock.wrongLeft", { n: e.data.left }) : t("lock.wrong")) : errorText(t, e));
    } finally { busyRef.current = false; setBusy(false); }
  }, [refresh, t]);

  const press = useCallback((d: string) => {
    if (wait > 0 || busyRef.current) return;
    setErr(null);
    setPin((p) => (p.length >= 8 ? p : p + d));
  }, [wait]);
  const back = () => setPin((p) => p.slice(0, -1));

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
      else if (e.key === "Enter" && pin.length >= 4) void submit(pin);
      else if (e.key === "Escape") setPin("");
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [press, submit, pin]);

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const btn = "u-press grid size-[68px] place-items-center rounded-full text-[24px] font-medium tabular text-white/90 transition-colors hover:bg-white/10 active:bg-white/15 disabled:opacity-30";
  return (
    <div className="u-fade fixed inset-0 z-[90] grid place-items-center bg-[#161b24]" dir="ltr">
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(241,207,123,.10) 0%, rgba(31,114,80,.16) 40%, transparent 70%)" }} />
      <div className="relative flex flex-col items-center">
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-white/[.07] text-[#f1cf7b]"><Lock className="size-6" /></div>
        <div className="font-kufi text-[20px] font-bold text-white">UniStaff</div>
        <div className="mt-1 text-[13px] text-white/55" dir="auto">{wait > 0 ? t("lock.wait", { n: wait }) : t("lock.enter")}</div>
        <div key={shake} className={cn("my-7 flex h-4 items-center gap-3.5", shake && "u-shake")}>
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
            <span key={i} className={cn("size-3.5 rounded-full border-2 transition-all duration-150",
              i < pin.length ? "scale-110 border-[#f1cf7b] bg-[#f1cf7b]" : "border-white/30")} />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-x-5 gap-y-3">
          {keys.map((k) => <button key={k} className={btn} disabled={wait > 0} onClick={() => press(k)}>{k}</button>)}
          <button className={cn(btn, "text-[13px]")} disabled={!pin} onClick={() => setPin("")} aria-label={t("a.clear")}>{pin ? t("lock.clear") : ""}</button>
          <button className={btn} disabled={wait > 0} onClick={() => press("0")}>0</button>
          <button className={btn} disabled={!pin} onClick={back} aria-label={t("lock.back")}><Delete className="size-6" /></button>
        </div>
        <button disabled={pin.length < 4 || busy || wait > 0} onClick={() => void submit(pin)}
          className="u-press mt-7 h-11 w-56 rounded-full bg-[#f1cf7b] text-[14px] font-semibold text-[#1b2230] transition-opacity disabled:opacity-25">
          {t("lock.open")}
        </button>
        <div className="mt-4 h-5 text-[13px] text-[#ff9b8f]" dir="auto">{err}</div>
      </div>
    </div>
  );
}
