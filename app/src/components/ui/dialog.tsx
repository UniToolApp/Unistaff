import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { Button } from "./button";

export function Dialog({ open, onClose, title, children, footer, width = 520, className, bodyClass }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number; className?: string; bodyClass?: string;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // the browser would pick the close button: start in the first field instead (not one that drops a list open)
      (d.querySelector<HTMLElement>("[data-autofocus]") ?? d.querySelector<HTMLElement>("[data-body] :is(input:not([role=combobox]),textarea):not(:disabled)"))?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }}
      // the browser may close a dialog on a second Esc without asking: put it back and let the owner decide
      onClose={(e) => { if (e.target !== ref.current) return; if (open && !ref.current.open) ref.current.showModal(); onClose(); }}
      onMouseDown={(e) => { downOnBackdrop.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && downOnBackdrop.current) onClose(); }}
      className={cn("u-dialog m-auto flex max-h-[calc(88*var(--vh))] flex-col overflow-hidden rounded-xl border border-border bg-surface p-0 text-fg shadow-2xl",
        "backdrop:bg-black/40 backdrop:backdrop-blur-[2px] backdrop:[animation:u-fade_220ms_both]", className)}
      style={{ width: `min(calc(92 * var(--vw)), ${width}px)`, maxWidth: "none" }}>
      <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</h2>
        <Button variant="ghost" size="icon" className="size-8" aria-label={t("a.close")} onClick={onClose}><X /></Button>
      </div>
      <div data-body className={cn("min-h-0 flex-1 overflow-y-auto p-5", bodyClass)}>{children}</div>
      {footer && <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-2/50 px-5 py-3">{footer}</div>}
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
      <Dialog open={!!state} onClose={() => done(false)} title={state?.title} width={440}
        footer={<>
          <Button data-autofocus={state?.danger ? "" : undefined} onClick={() => done(false)}>{state?.cancel ?? t("a.cancel")}</Button>
          <Button data-autofocus={state?.danger ? undefined : ""} variant={state?.danger ? "danger" : "primary"} onClick={() => done(true)}>{state?.confirm ?? t("a.continue")}</Button>
        </>}>
        <div className="text-[13.5px] leading-relaxed text-muted">{state?.text}</div>
      </Dialog>
    </C.Provider>
  );
}
export const useConfirm = () => useContext(C);
