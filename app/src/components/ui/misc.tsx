import { X, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import { cn, reducedMotion } from "../../lib/utils";

/** An empty page: an illustration, what to do, and the button that does it. */
export function EmptyState({ title, text, action, className, small, icon }: { title: ReactNode; text?: ReactNode; action?: ReactNode; className?: string; small?: boolean; icon?: ReactNode }) {
  return (
    <div className={cn("u-fade relative flex flex-col items-center justify-center gap-3 overflow-hidden px-6 text-center", small ? "py-8" : "py-12", className)}>
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-6 size-64 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent)_13%,transparent),transparent_68%)]" />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-10 h-28 w-56 -translate-x-1/2">
        {[[6, 20, 5], [92, 8, 4], [80, 70, 6], [14, 78, 3], [50, 0, 3]].map(([x, y, r], i) => (
          <span key={i} className="u-float absolute rounded-full bg-accent/25" style={{ left: `${x}%`, top: `${y}%`, width: r * 2, height: r * 2, animationDelay: `${i * 0.6}s` }} />
        ))}
      </div>
      <FormIllustration icon={icon} className={cn("relative", small && "-my-2 scale-[.82]")} />
      <div className="relative mt-1 text-base font-semibold text-fg">{title}</div>
      {text && <p className="relative max-w-md text-sm text-muted">{text}</p>}
      {action && <div className="relative mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Line illustration of an employee's form whose bubbles fill in, drawn in the theme's colours. */
function FormIllustration({ icon, className }: { icon?: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto h-[118px] w-[150px]", className)} aria-hidden>
      <div className="absolute inset-x-6 bottom-1 h-3 rounded-[50%] bg-fg/[0.06] blur-[2px]" />
      <svg viewBox="0 0 150 118" className="u-float absolute inset-0 size-full">
        <rect x="34" y="6" width="82" height="100" rx="6" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.5" />
        <rect x="44" y="16" width="20" height="24" rx="3" fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth="1.2" />
        <circle cx="54" cy="25" r="4" fill="var(--border-strong)" opacity="0.8" />
        <path d="M47 38c.6-4.6 3.4-7 7-7s6.4 2.4 7 7z" fill="var(--border-strong)" opacity="0.8" />
        <rect x="71" y="19" width="34" height="5" rx="2.5" fill="var(--border-strong)" opacity="0.7" />
        <rect x="71" y="29" width="22" height="4" rx="2" fill="var(--border)" />
        {[0, 1, 2, 3].map((r) => (
          <g key={r} transform={`translate(44 ${50 + r * 13})`}>
            <circle cx="4.5" cy="3" r="4.2" stroke={r < 3 ? "var(--accent)" : "var(--border-strong)"} strokeWidth="1.3" fill="var(--accent)" fillOpacity={r < 3 ? 1 : 0}
              style={r < 3 ? { animation: `u-bubble-fill 2.4s ${0.25 + r * 0.35}s ease-out both` } : undefined} />
            <rect x="15" y="1" width={[44, 34, 40, 26][r]} height="4" rx="2" fill="var(--border)" />
          </g>
        ))}
      </svg>
      {icon && <span className="absolute bottom-2 end-3 flex size-10 items-center justify-center rounded-xl border border-border bg-surface text-accent shadow-sm [&_svg]:size-5">{icon}</span>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("u-skel h-4", className)} />;
}

/** Placeholder of a table while it loads. `bare` leaves out the frame (inside a card). */
export function SkeletonRows({ rows = 6, cols = 4, bare }: { rows?: number; cols?: number; bare?: boolean }) {
  return (
    <div role="status" aria-busy className={cn("u-fade overflow-hidden", !bare && "rounded-lg border border-border bg-surface")}>
      <div className="flex gap-4 border-b border-border bg-surface-2/60 px-5 py-3">
        {Array.from({ length: cols }, (_, i) => <Skeleton key={i} className="h-3 flex-1" />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-border px-5 py-3.5 last:border-0">
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cn("h-3.5 flex-1", c === 0 && "max-w-40", (r + c) % 3 === 0 && "max-w-24")} />)}
        </div>
      ))}
    </div>
  );
}

/** Tabs on a line: the open one is a sheet in front, with the ink line gliding under it. */
export function Tabs<T extends string>({ value, onChange, tabs, className }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number; icon?: ReactNode }[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ x: number; w: number } | null>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (el) setLine({ x: el.offsetLeft, w: el.offsetWidth });
    };
    place();
    const tm = setTimeout(() => (first.current = false), 60);
    void document.fonts?.ready.then(place);
    return () => clearTimeout(tm);
  }, [value, tabs.length]);
  return (
    <div ref={ref} role="tablist" className={cn("relative mb-5 flex items-end gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none]", className)}>
      {line && <span aria-hidden className="absolute bottom-0 h-[2px] rounded-full bg-accent"
        style={{ left: line.x, width: line.w, transition: first.current ? "none" : "left 300ms var(--ease-out), width 300ms var(--ease-out)" }} />}
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={t.value === value} onClick={() => onChange(t.value)}
          className={cn("flex shrink-0 items-center gap-2 whitespace-nowrap rounded-t-lg px-3.5 py-2 text-sm transition-colors [&_svg]:size-4",
            t.value === value ? "bg-surface font-semibold text-fg" : "text-muted hover:bg-surface-2 hover:text-fg")}>
          {t.icon}{t.label}
          {t.count !== undefined && t.count > 0 && <span className="tabular rounded-full bg-surface-2 px-1.5 text-2xs text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A floating bar that rises from the bottom while rows are selected. */
export function SelectionBar({ count, actions, onClear }: { count: number; onClear: () => void; actions: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean }[] }) {
  const { t } = useI18n();
  if (!count) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center" style={{ bottom: "calc(var(--dock-h) + 24px)" }}>
      <div className="u-rise pointer-events-auto flex items-center gap-1 rounded-2xl border border-border bg-surface/95 p-1.5 shadow-2xl backdrop-blur-md">
        <span key={count} className="u-pop tabular flex h-8 min-w-8 items-center justify-center rounded-xl bg-accent px-2.5 text-sm font-bold text-accent-fg">{count}</span>
        <span className="px-2 text-sm text-muted">{t("c.selectedWord")}</span>
        <span className="mx-1 h-6 w-px bg-border" />
        {actions.map((a) => (
          <button key={a.label} type="button" onClick={a.onClick} className={cn("u-press flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm hover:bg-surface-2", a.danger ? "text-danger" : "text-fg")}>
            <a.icon className="size-4" />{a.label}
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-border" />
        <button type="button" aria-label={t("a.deselect")} title={t("a.deselect")} onClick={onClear} className="u-press flex size-8 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg"><X className="size-4" /></button>
      </div>
    </div>
  );
}

const BUBBLES = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.2;
  const d = 92 + (i % 3) * 26;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, s: 10 + (i % 4) * 4, filled: i % 3 !== 0, delay: 380 + (i % 5) * 40 };
});

/** A short "done" moment for big operations: a check draws itself while bubbles burst out. */
export function Celebrate({ open, title, items, onClose }: { open: boolean; title: ReactNode; items?: { label: ReactNode; value: ReactNode }[]; onClose: () => void }) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[9600] flex items-center justify-center p-4" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="u-fade absolute inset-0 bg-[rgb(10_14_20/0.45)] backdrop-blur-[5px]" aria-hidden onMouseDown={onClose} />
      <div role="dialog" aria-modal className="u-pop relative w-[min(440px,100%)] rounded-2xl border border-border bg-surface px-7 pb-6 pt-8 text-center shadow-2xl">
        <div className="relative mx-auto mb-4 size-[104px]">
          <span className="u-ring absolute inset-0 rounded-full border-4 border-success/50" style={{ animationDelay: "350ms" }} />
          {BUBBLES.map((b, i) => (
            <span key={i} className={cn("u-burst absolute left-1/2 top-1/2 rounded-full border-2", b.filled ? "border-accent bg-accent" : "border-success")}
              style={{ width: b.s, height: b.s, ["--dx" as string]: `${b.dx}px`, ["--dy" as string]: `${b.dy}px`, animationDelay: `${b.delay}ms` }} />
          ))}
          <svg viewBox="0 0 104 104" className="relative size-full">
            <circle cx="52" cy="52" r="46" fill="var(--success-soft)" className="u-fade" />
            <circle cx="52" cy="52" r="46" fill="none" stroke="var(--success)" strokeWidth="5" strokeLinecap="round" className="u-draw" style={{ ["--len" as string]: 290, transform: "rotate(-90deg)", transformOrigin: "52px 52px" }} />
            <path d="M32 54 L46 67 L73 39" fill="none" stroke="var(--success)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" className="u-draw" style={{ ["--len" as string]: 64, animationDelay: "420ms" }} />
          </svg>
        </div>
        <h2 className="u-fade font-display text-2xl font-semibold" style={{ animationDelay: "250ms" }}>{title}</h2>
        {items && (
          <div className="u-stagger mt-5 flex justify-center gap-2">
            {items.map((x, i) => (
              <div key={i} className="min-w-28 flex-1 rounded-xl border border-border bg-surface-2/60 px-2 py-2.5">
                <span className="tabular block text-2xl font-bold leading-none"><CountUp value={x.value} ms={900} /></span>
                <span className="mt-1 block text-xs text-muted">{x.label}</span>
              </div>
            ))}
          </div>
        )}
        <button type="button" autoFocus onClick={onClose} className="u-press mt-6 h-10 rounded-lg bg-accent px-6 text-sm font-semibold text-accent-fg hover:bg-accent-hover">{t("a.done")}</button>
      </div>
    </div>
  );
}

export function CountUp({ value, ms = 700 }: { value: ReactNode; ms?: number }) {
  const n = typeof value === "number" ? value : NaN;
  const [v, setV] = useState(0);
  useLayoutEffect(() => {
    if (isNaN(n)) return;
    if (reducedMotion()) { setV(n); return; }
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
          <span className="w-28 shrink-0 truncate text-xs text-muted group-hover:text-fg">{d.label}</span>
          <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <span className="u-grow-x absolute inset-y-0 start-0 rounded-full bg-accent" style={{ width: `${(d.value / max) * 100}%`, animationDelay: `${i * 40}ms` }} />
          </span>
          <span className="w-8 shrink-0 text-end text-xs font-semibold tabular">{d.value}</span>
        </button>
      ))}
    </div>
  );
}
