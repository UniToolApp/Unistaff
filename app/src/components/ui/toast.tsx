import { Check, CircleExclamationPoint, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { topDialog, useTopLayer } from "../../lib/toplayer";
import { cn } from "../../lib/utils";

type Kind = "success" | "error" | "info";
interface T { id: number; kind: Kind; text: string; detail?: string; action?: { label: string; run: () => void }; leaving?: boolean }
interface Ctx { show: (kind: Kind, text: string, opts?: { action?: T["action"]; detail?: string }) => void; success: (t: string, o?: { action?: T["action"] }) => void;
  error: (t: string, detail?: string) => void; info: (t: string, o?: { action?: T["action"] }) => void }
const C = createContext<Ctx>(null!);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => {
    setItems((l) => l.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 200);
  }, []);
  const show = useCallback((kind: Kind, text: string, opts: { action?: T["action"]; detail?: string } = {}) => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-4), { id, kind, text, ...opts }]);
    setTimeout(() => dismiss(id), kind === "error" ? 7000 : opts.action ? 6000 : 3500);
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
          <div key={x.id} className={cn("pointer-events-auto flex items-start gap-3 rounded-lg border border-border bg-surface p-3 shadow-xl",
            x.leaving ? "u-toast-out" : "u-toast-in")}>
            <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full [&_svg]:size-3.5",
              x.kind === "success" ? "bg-success-soft text-success" : x.kind === "error" ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent-strong")}>
              {x.kind === "success" ? <Check strokeWidth={3} /> : x.kind === "error" ? <CircleExclamationPoint /> : <Info />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] leading-5">{x.text}</div>
              {x.detail && <details className="mt-1 text-[11.5px] text-muted"><summary className="cursor-default">…</summary><pre className="whitespace-pre-wrap break-all" dir="ltr">{x.detail}</pre></details>}
            </div>
            {x.action && (
              <button className="u-press rounded px-2 py-0.5 text-[13px] font-semibold text-accent hover:bg-accent-soft"
                onClick={() => { x.action!.run(); dismiss(x.id); }}>{x.action.label}</button>
            )}
            <button aria-label="close" className="text-muted hover:text-fg [&_svg]:size-4" onClick={() => dismiss(x.id)}><X /></button>
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
export const useToast = () => useContext(C);
