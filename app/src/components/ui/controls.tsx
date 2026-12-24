import { Check, Minus } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const id = useId();
  const knob = (
    <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45",
        checked ? "bg-accent" : "bg-border-strong")}>
      <span className={cn("absolute size-4 rounded-full bg-white shadow transition-[inset-inline-start]", checked ? "start-[18px]" : "start-0.5")} />
    </button>
  );
  if (!label && !hint) return knob;
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-3 py-1 text-sm text-fg">
      <span className="min-w-0">{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
      {knob}
    </label>
  );
}

/** Pick one: the chosen option's bubble is shaded, as on paper. */
export function Segmented<T extends string>({ value, onChange, options, className, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: "sm" | "md";
}) {
  const box = useRef<HTMLDivElement>(null);
  const step = (e: React.KeyboardEvent) => {
    const d = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const rtl = getComputedStyle(box.current!).direction === "rtl" || e.key === "ArrowDown" || e.key === "ArrowUp";
    const i = (options.findIndex((o) => o.value === value) + (rtl ? d : -d) + options.length) % options.length;
    onChange(options[i].value);
    box.current?.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus();
  };
  return (
    <div ref={box} role="radiogroup" onKeyDown={step} className={cn("inline-flex max-w-full overflow-x-auto rounded-md border border-border bg-surface-2 p-0.5 [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)}
          className={cn("flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] px-2.5 text-xs font-medium transition-colors",
            size === "sm" ? "py-1" : "py-1.5", value === o.value ? "bg-surface text-fg shadow-sm ring-1 ring-border" : "text-muted hover:text-fg")}>
          <span aria-hidden className="u-bubble" />{o.label}
        </button>
      ))}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, indeterminate, className, ariaLabel }: {
  checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; indeterminate?: boolean; className?: string; ariaLabel?: string;
}) {
  const box = (
    <button type="button" role="checkbox" aria-checked={indeterminate ? "mixed" : checked} aria-label={ariaLabel} onClick={() => onChange(!checked)}
      className={cn("inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        checked || indeterminate ? "border-accent bg-accent text-accent-fg" : "border-border-strong bg-surface hover:border-accent")}>
      {indeterminate ? <Minus className="size-3" strokeWidth={3} /> : checked ? <Check className="size-3" strokeWidth={3} /> : null}
    </button>
  );
  return <label className={cn("inline-flex cursor-pointer items-center gap-2 text-sm", className)} onClick={(e) => e.stopPropagation()}>{box}{label}</label>;
}

export function Field({ label, hint, error, children, className, required }: { label?: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string; required?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} role="group" aria-labelledby={label ? id : undefined} data-invalid={error ? "" : undefined} className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && <div id={id} className="cursor-default text-sm font-medium text-fg" onClick={() => box.current?.querySelector<HTMLElement>("input,textarea,button")?.focus()}>
        {label}{required && <span className="text-danger" aria-hidden> *</span>}</div>}
      {children}
      {error ? <p role="alert" className="u-fade text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
