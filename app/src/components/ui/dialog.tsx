import { TriangleAlert, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import { cn, reducedMotion } from "../../lib/utils";
import { Button } from "./button";

/** Modal built on the native <dialog>. Without a title it is a bare panel (the search palette). */
export function Dialog({ open, onClose, title, children, footer, width = 520, className, bodyClass }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; width?: number; className?: string; bodyClass?: string;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const downOnBackdrop = useRef(false);
  // the last content stays in place while the closing animation plays
  const [shown, setShown] = useState(open);
  const last = useRef({ title, children, footer, width });
  if (open) last.current = { title, children, footer, width };
  if (open && !shown) setShown(true);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      d.classList.remove("u-closing");
      if (d.open) return;
      d.showModal();
      // the browser would pick the close button: start in the first field instead (not one that drops a list open)
      (d.querySelector<HTMLElement>("[data-autofocus]") ?? d.querySelector<HTMLElement>("[data-body] :is(input:not([role=combobox]),textarea):not(:disabled)"))?.focus();
      return;
    }
    const end = () => { d.classList.remove("u-closing"); d.close(); setShown(false); };
    if (!d.open || reducedMotion()) { end(); return; }
    d.classList.add("u-closing");
    const h = setTimeout(end, 150);
    return () => clearTimeout(h);
  }, [open, shown]);
  if (!open && !shown) return null;
  const c = open ? { title, children, footer, width } : last.current;
  return (
    <dialog ref={ref} aria-labelledby={c.title ? titleId : undefined} onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); if (open) onClose(); }}
      // the browser may close a dialog on a second Esc without asking: put it back and let the owner decide
      onClose={(e) => { if (e.target !== ref.current || !open) return; if (!ref.current.open) ref.current.showModal(); onClose(); }}
      onMouseDown={(e) => { downOnBackdrop.current = e.target === ref.current; }}
      onClick={(e) => { if (open && e.target === ref.current && downOnBackdrop.current) onClose(); }}
      className={cn("m-auto overflow-hidden rounded-xl border border-border bg-surface p-0 text-fg shadow-2xl", !open && "pointer-events-none", className)}
      style={{ width: `min(calc(92 * var(--vw)), ${c.width}px)`, maxWidth: "none" }}>
      <div className="flex max-h-[calc(88*var(--vh))] flex-col">
        {c.title !== undefined && (
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <h2 id={titleId} className="min-w-0 truncate text-base font-semibold">{c.title}</h2>
            <button type="button" onClick={onClose} aria-label={t("a.close")} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg"><X className="size-4" /></button>
          </div>
        )}
        <div data-body className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", bodyClass)}>{c.children}</div>
        {c.footer && <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-2/50 px-5 py-3">{c.footer}</div>}
      </div>
    </dialog>
  );
}

interface ConfirmOpts { title: string; text?: ReactNode; confirm?: string; danger?: boolean; cancel?: string }
const C = createContext<(o: ConfirmOpts) => Promise<boolean>>(null!);

/** Replaces window.confirm(). */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const done = (v: boolean) => { state?.resolve(v); setState(null); };
  return (
    <C.Provider value={ask}>
      {children}
      <Dialog open={!!state} onClose={() => done(false)} title={state?.title ?? ""} width={440}
        footer={<>
          <Button variant="ghost" data-autofocus={state?.danger ? "" : undefined} onClick={() => done(false)}>{state?.cancel ?? t("a.cancel")}</Button>
          <Button data-autofocus={state?.danger ? undefined : ""} variant={state?.danger ? "danger" : "primary"}
            className={state?.danger ? "border-danger bg-danger text-white hover:bg-danger/90 dark:text-[#2a0c09]" : undefined} onClick={() => done(true)}>{state?.confirm ?? t("a.continue")}</Button>
        </>}>
        <div className="flex gap-3 text-sm leading-relaxed">
          {state?.danger && <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger"><TriangleAlert className="size-4.5" /></span>}
          <div className="pt-1.5">{state?.text}</div>
        </div>
      </Dialog>
    </C.Provider>
  );
}
export const useConfirm = () => useContext(C);
