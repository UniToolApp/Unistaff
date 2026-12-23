import { Check } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45",
          checked ? "bg-accent" : "bg-border-strong")}>
        <span className="absolute top-0.5 size-4 rounded-full bg-white shadow transition-[inset-inline-start] duration-300 ease-[var(--ease-spring)]"
          style={{ insetInlineStart: checked ? 18 : 2 }} />
      </button>
      {(label || hint) && (
        <label htmlFor={id} className="min-w-0 cursor-default">
          {label && <div className="text-[13px] font-medium leading-6">{label}</div>}
          {hint && <div className="text-[12px] text-muted">{hint}</div>}
        </label>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; icon?: ReactNode }[]; className?: string; size?: "sm" | "md";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
    const tm = setTimeout(() => (first.current = false), 50);
    return () => clearTimeout(tm);
  }, [value, options.length]);
  return (
    <div ref={ref} role="group" className={cn("relative inline-flex rounded-lg border border-border bg-surface-2 p-0.5", className)}>
      {pill && <span className="absolute inset-y-0.5 rounded-md border border-border bg-surface shadow-sm"
        style={{ left: pill.x, width: pill.w, transition: first.current ? "none" : "left 260ms var(--ease-out), width 260ms var(--ease-out)" }} />}
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cn("u-press relative z-[1] inline-flex items-center gap-1.5 rounded-md font-medium [&_svg]:size-4",
            size === "sm" ? "h-7 px-2.5 text-[12.5px]" : "h-8 px-3 text-[13px]", o.value === value ? "text-fg" : "text-muted hover:text-fg")}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, indeterminate, className, ariaLabel }: {
  checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; indeterminate?: boolean; className?: string; ariaLabel?: string;
}) {
  return (
    <label className={cn("inline-flex cursor-default items-center gap-2 text-[13px]", className)} onClick={(e) => e.stopPropagation()}>
      <button type="button" role="checkbox" aria-checked={indeterminate ? "mixed" : checked} aria-label={ariaLabel} onClick={() => onChange(!checked)}
        className={cn("grid size-[18px] shrink-0 place-items-center rounded-[4px] border transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
          checked || indeterminate ? "border-accent bg-accent text-accent-fg" : "border-border-strong bg-surface hover:border-accent")}>
        {indeterminate ? <span className="h-0.5 w-2.5 rounded bg-current" /> : checked ? (
          <svg viewBox="0 0 16 16" className="u-check size-3"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : null}
      </button>
      {label}
    </label>
  );
}

export function Radio({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: ReactNode }) {
  return (
    <label className="inline-flex cursor-default items-center gap-2 text-[13px]">
      <button type="button" role="radio" aria-checked={checked} onClick={onChange}
        className={cn("grid size-[18px] place-items-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-ring",
          checked ? "border-accent" : "border-border-strong hover:border-accent")}>
        {checked && <span className="u-pop size-2.5 rounded-full bg-accent" />}
      </button>
      {label}
    </label>
  );
}

export function Field({ label, hint, error, children, className, required }: { label?: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string; required?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} role="group" aria-labelledby={label ? id : undefined} data-invalid={error ? "" : undefined} className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && <div id={id} className="cursor-default text-[13px] font-medium" onClick={() => box.current?.querySelector<HTMLElement>("input,textarea,button")?.focus()}>
        {label}{required && <span className="text-danger" aria-hidden> *</span>}</div>}
      {children}
      {error ? <div role="alert" className="u-fade text-[12px] text-danger">{error}</div> : hint ? <div className="text-[12px] text-muted">{hint}</div> : null}
    </div>
  );
}

export const CheckMark = Check;
