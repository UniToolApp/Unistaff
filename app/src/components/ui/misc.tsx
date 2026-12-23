import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "../../lib/i18n";
import { cn } from "../../lib/utils";

/** Animated line illustration: a folder with documents. */
export function EmptyState({ title, text, action, className, small }: { title: ReactNode; text?: ReactNode; action?: ReactNode; className?: string; small?: boolean }) {
  return (
    <div className={cn("u-fade-up flex flex-col items-center justify-center text-center", small ? "py-8" : "py-14", className)}>
      <svg viewBox="0 0 120 90" className={cn("text-accent", small ? "mb-3 h-14" : "mb-4 h-20")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <style>{`.ea{stroke-dasharray:260;stroke-dashoffset:260;animation:u-draw 1.2s var(--ease-out) forwards}.eb{animation-delay:.25s}.ec{animation-delay:.5s}`}</style>
        <path className="ea" d="M14 30h30l8 8h54v40a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" opacity=".9" />
        <path className="ea eb" d="M34 22h40l12 12v40" opacity=".55" />
        <path className="ea ec" d="M44 52h32M44 62h22" opacity=".7" />
      </svg>
      <div className="text-[15px] font-semibold">{title}</div>
      {text && <p className="mt-1 max-w-md text-[13px] text-muted">{text}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("u-skel h-4", className)} />;
}

export function SkeletonRows({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4">{Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cn("h-4 flex-1", c === 1 && "flex-[2]")} />)}</div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs, className }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number; icon?: ReactNode }[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ x: number; w: number } | null>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el) setLine({ x: el.offsetLeft, w: el.offsetWidth });
    const tm = setTimeout(() => (first.current = false), 60);
    void document.fonts?.ready.then(() => { const e2 = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]'); if (e2) setLine({ x: e2.offsetLeft, w: e2.offsetWidth }); });
    return () => clearTimeout(tm);
  }, [value, tabs.length]);
  return (
    <div ref={ref} role="tablist" className={cn("relative mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none]", className)}>
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={t.value === value} onClick={() => onChange(t.value)}
          className={cn("u-press inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-2.5 pt-1 text-[13.5px] [&_svg]:size-4",
            t.value === value ? "font-semibold text-fg" : "text-muted hover:text-fg")}>
          {t.icon}{t.label}
          {t.count !== undefined && t.count > 0 && <span className="rounded-full bg-surface-2 px-1.5 text-[11px] tabular text-muted">{t.count}</span>}
        </button>
      ))}
      {line && <span className="absolute bottom-0 h-[2px] rounded-full bg-accent"
        style={{ left: line.x, width: line.w, transition: first.current ? "none" : "left 300ms var(--ease-out), width 300ms var(--ease-out)" }} />}
    </div>
  );
}

export function SelectionBar({ count, children, onClear, label }: { count: number; children: ReactNode; onClear: () => void; label: string }) {
  const { t } = useI18n();
  if (!count) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[800] flex justify-center" style={{ bottom: "calc(var(--dock-h) + 24px)" }}>
    <div className="u-rise pointer-events-auto flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 shadow-2xl">
      <span className="rounded-md bg-accent-soft px-2 py-1 text-[12.5px] font-semibold tabular text-accent-strong">{label}</span>
      <div className="mx-1 h-6 w-px bg-border" />
      {children}
      <button type="button" aria-label={t("a.deselect")} title={t("a.deselect")} className="u-press ms-1 rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-fg [&_svg]:size-4" onClick={onClear}><X /></button>
    </div>
    </div>
  );
}

/** Big success overlay: drawn check, ring burst and key numbers. */
export function Celebrate({ open, title, items, onClose }: { open: boolean; title: ReactNode; items?: { label: ReactNode; value: ReactNode }[]; onClose: () => void }) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div className="u-backdrop fixed inset-0 z-[9600] grid place-items-center bg-black/40 backdrop-blur-[2px]" onClick={onClose}>
      <div className="u-dialog flex w-[min(calc(92*var(--vw)),420px)] flex-col items-center rounded-xl border border-border bg-surface px-8 py-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative mb-4 grid size-20 place-items-center">
          <span className="u-burst absolute inset-0 rounded-full border-4 border-accent" />
          <span className="grid size-20 place-items-center rounded-full bg-accent-soft text-accent">
            <svg viewBox="0 0 24 24" className="u-check size-10"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </div>
        <div className="font-kufi text-[18px] font-bold">{title}</div>
        {items && (
          <div className="mt-5 grid w-full grid-cols-2 gap-3">
            {items.map((x, i) => (
              <div key={i} className="u-fade-up rounded-lg bg-surface-2 p-3" style={{ animationDelay: `${200 + i * 80}ms` }}>
                <div className="tabular text-[22px] font-bold"><CountUp value={x.value} /></div>
                <div className="text-[12px] text-muted">{x.label}</div>
              </div>
            ))}
          </div>
        )}
        <button autoFocus className="u-press mt-6 h-9 rounded-md bg-accent px-6 text-[13.5px] font-medium text-accent-fg hover:bg-accent-hover" onClick={onClose}>{t("a.done")}</button>
      </div>
    </div>
  );
}

export function CountUp({ value, ms = 700 }: { value: ReactNode; ms?: number }) {
  const n = typeof value === "number" ? value : NaN;
  const [v, setV] = useState(isNaN(n) ? 0 : 0);
  useLayoutEffect(() => {
    if (isNaN(n)) return;
    if (document.documentElement.dataset.motion === "reduce") { setV(n); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n, ms]);
  if (isNaN(n)) return <>{value}</>;
  return <>{new Intl.NumberFormat("en-US").format(v)}</>;
}

export function Bars({ data, onPick }: { data: { label: string; value: number }[]; onPick?: (label: string) => void }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-2.5">
      {data.map((d, i) => (
        <button key={d.label} className="group flex w-full items-center gap-3 text-start" onClick={() => onPick?.(d.label)} disabled={!onPick}>
          <span className="w-28 shrink-0 truncate text-[12.5px] text-muted group-hover:text-fg">{d.label}</span>
          <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <span className="u-grow-x absolute inset-y-0 start-0 rounded-full bg-accent" style={{ width: `${(d.value / max) * 100}%`, animationDelay: `${i * 40}ms` }} />
          </span>
          <span className="w-8 shrink-0 text-end text-[12.5px] font-semibold tabular">{d.value}</span>
        </button>
      ))}
    </div>
  );
}
