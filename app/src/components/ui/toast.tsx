import { Info, TriangleAlert, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { topDialog, useTopLayer } from "../../lib/toplayer";
import { useI18n } from "../../lib/i18n";
import { cn } from "../../lib/utils";

type Kind = "success" | "error" | "info";
interface T { id: number; kind: Kind; text: string; detail?: string; action?: { label: string; run: () => void }; leaving?: boolean; ms: number }
interface Ctx { show: (kind: Kind, text: string, opts?: { action?: T["action"]; detail?: string }) => void; success: (t: string, o?: { action?: T["action"] }) => void;
  error: (t: string, detail?: string) => void; info: (t: string, o?: { action?: T["action"] }) => void }
const C = createContext<Ctx>(null!);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [items, setItems] = useState<T[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => {
    setItems((l) => l.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 200);
  }, []);
  const show = useCallback((kind: Kind, text: string, opts: { action?: T["action"]; detail?: string } = {}) => {
    const id = ++seq.current;
    const ms = kind === "error" ? 7000 : opts.action ? 6000 : 3500;
    setItems((l) => [...l.slice(-4), { id, kind, text, ms, ...opts }]);
    setTimeout(() => dismiss(id), ms);
  }, [dismiss]);
  // one stable object: showing a message must not re-render every page and form that can show one
  const value = useMemo<Ctx>(() => ({
    show,
    success: (t, o) => show("success", t, o),
    error: (t, detail) => show("error", t, { detail }),
    info: (t, o) => show("info", t, o),
  }), [show]);
  const box = useRef<HTMLDivElement>(null);
  useTopLayer(box, items.length > 0, items[items.length - 1]?.id);
  return (
    <C.Provider value={value}>
      {children}
      <div ref={box} popover="manual" // over a dialog: on the side away from its Save button
        className={cn("u-layer pointer-events-none fixed z-[9000] w-[380px] max-w-[calc(92*var(--vw))] flex-col gap-2 [&:popover-open]:flex", topDialog() ? "start-5" : "end-5")}
        style={{ bottom: "calc(var(--dock-h) + 20px)" }} role="status" aria-live="polite">
        {items.map((x) => (
          <div key={x.id} className={cn("pointer-events-auto relative flex items-start gap-2.5 overflow-hidden rounded-lg border bg-surface px-3.5 py-3 text-sm text-fg shadow-lg",
            x.leaving ? "u-toast-out" : "u-toast-in", x.kind === "error" ? "border-danger/30" : "border-border")}>
            {x.kind === "error" ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" /> : x.kind === "info" ? <Info className="mt-0.5 size-4 shrink-0 text-accent" /> : <DrawnCheck />}
            <div className="min-w-0 flex-1">
              {x.text}
              {x.detail && <details className="mt-1 text-xs text-muted"><summary className="cursor-default">…</summary><pre className="whitespace-pre-wrap break-all" dir="ltr">{x.detail}</pre></details>}
            </div>
            {x.action && (
              <button type="button" className="u-press -my-1 rounded-md px-2 py-1 text-xs font-semibold text-accent-strong hover:bg-accent-soft"
                onClick={() => { x.action!.run(); dismiss(x.id); }}>{x.action.label}</button>
            )}
            <button type="button" aria-label={t("a.close")} className="-m-1 rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" onClick={() => dismiss(x.id)}><X className="size-3.5" /></button>
            {/* time left */}
            <span aria-hidden className="u-timeleft absolute inset-x-0 bottom-0 h-[2px] origin-left bg-accent/40 rtl:origin-right" style={{ animationDuration: `${x.ms}ms` }} />
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
export const useToast = () => useContext(C);

/** Success mark that draws itself: every finished operation ends with it. */
function DrawnCheck() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 size-[18px] shrink-0" aria-hidden>
      <circle cx="10" cy="10" r="8.5" fill="var(--success-soft)" stroke="var(--success)" strokeWidth="1.6" className="u-draw" style={{ ["--len" as string]: 54, transform: "rotate(-90deg)", transformOrigin: "10px 10px" }} />
      <path d="M6 10.4 L8.8 13 L14 7.4" fill="none" stroke="var(--success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="u-draw" style={{ ["--len" as string]: 13, animationDelay: "280ms" }} />
    </svg>
  );
}
