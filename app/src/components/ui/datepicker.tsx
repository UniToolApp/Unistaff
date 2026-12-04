import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { cn, fmtDate, fmtMonth, today } from "../../lib/utils";
import { Popover } from "./select";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function DatePicker({ value, onChange, invalid, disabled, placeholder, className, size = "md" }: {
  value: string | null | undefined; onChange: (v: string | null) => void; invalid?: boolean; disabled?: boolean; placeholder?: string; className?: string; size?: "sm" | "md";
}) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const base = value ? new Date(value + "T00:00:00") : new Date();
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() });
  const [typed, setTyped] = useState("");
  const locale = lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
  const monthName = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(view.y, view.m, 1));
  // week starts on Saturday
  const days = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const offset = (first.getDay() + 1) % 7;
    const out: (Date | null)[] = Array(offset).fill(null);
    const n = new Date(view.y, view.m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) out.push(new Date(view.y, view.m, d));
    return out;
  }, [view]);
  const wd = useMemo(() => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(2024, 0, 6 + i))), [locale]);
  const move = (by: number) => setView((v) => { const d = new Date(v.y, v.m + by, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const pick = (v: string | null) => { onChange(v); setOpen(false); };
  const td = today();
  const rtl = lang === "ar";
  return (
    <>
      <button ref={btn} type="button" disabled={disabled} aria-invalid={invalid || undefined}
        onClick={() => { const b = value ? new Date(value + "T00:00:00") : new Date(); setView({ y: b.getFullYear(), m: b.getMonth() }); setTyped(value ?? ""); setOpen((o) => !o); }}
        className={cn("flex w-full items-center gap-2 rounded-md border border-border-strong/80 bg-surface px-3 text-start outline-none transition-[border-color,box-shadow]",
          "focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-60 aria-[invalid=true]:border-danger",
          size === "sm" ? "h-8 text-[13px]" : "h-9 text-[13.5px]", open && "border-accent ring-2 ring-accent/40", className)}>
        <CalendarDays className="size-4 shrink-0 text-muted" />
        <span className={cn("min-w-0 flex-1 truncate tabular", !value && "text-muted/80")}>{value ? fmtDate(value, lang) : placeholder ?? "—"}</span>
        {value && !disabled && <span role="button" aria-label={t("a.clear")} onClick={(e) => { e.stopPropagation(); onChange(null); }} className="text-muted hover:text-fg"><X className="size-3.5" /></span>}
      </button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} minWidth={272} className="p-3">
        <div className="mb-2 flex items-center gap-1">
          <button className="u-press grid size-7 place-items-center rounded-md hover:bg-surface-2" onClick={() => move(-1)} aria-label="previous">{rtl ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}</button>
          <div className="flex-1 text-center text-[13px] font-semibold">{monthName}</div>
          <button className="u-press grid size-7 place-items-center rounded-md hover:bg-surface-2" onClick={() => move(1)} aria-label="next">{rtl ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}</button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {wd.map((w, i) => <div key={i} className="pb-1 text-[11px] text-muted">{w}</div>)}
          {days.map((d, i) => {
            if (!d) return <div key={i} />;
            const v = iso(d);
            return (
              <button key={i} onClick={() => pick(v)}
                className={cn("u-press h-8 rounded-md text-[12.5px] tabular", v === value ? "bg-accent font-semibold text-accent-fg" : v === td ? "font-semibold text-accent ring-1 ring-accent/40" : "hover:bg-surface-2")}>
                {d.getDate()}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
          <input dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="YYYY-MM-DD"
            onKeyDown={(e) => { if (e.key === "Enter" && /^\d{4}-\d{2}-\d{2}$/.test(typed)) pick(typed); }}
            className="h-7 min-w-0 flex-1 rounded-md border border-border-strong/80 bg-surface px-2 text-[12.5px] tabular outline-none focus:border-accent" />
          <button className="u-press h-7 rounded-md bg-accent-soft px-2.5 text-[12px] font-medium text-accent-strong" onClick={() => pick(td)}>{t("c.today")}</button>
        </div>
      </Popover>
    </>
  );
}

export function MonthPicker({ value, onChange, className, size = "md" }: { value: string | null | undefined; onChange: (v: string | null) => void; className?: string; size?: "sm" | "md" }) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const [year, setYear] = useState(() => Number((value || today()).slice(0, 4)));
  const locale = lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
  const rtl = lang === "ar";
  return (
    <>
      <button ref={btn} type="button" onClick={() => { setYear(Number((value || today()).slice(0, 4))); setOpen((o) => !o); }}
        className={cn("flex items-center gap-2 rounded-md border border-border-strong/80 bg-surface px-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
          size === "sm" ? "h-8 text-[13px]" : "h-9 text-[13.5px]", open && "border-accent ring-2 ring-accent/40", className)}>
        <CalendarDays className="size-4 text-muted" />
        <span className="min-w-0 flex-1 truncate">{value ? fmtMonth(value, lang) : "—"}</span>
      </button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} minWidth={250} className="p-3">
        <div className="mb-2 flex items-center">
          <button className="u-press grid size-7 place-items-center rounded-md hover:bg-surface-2" onClick={() => setYear((y) => y - 1)} aria-label="previous">{rtl ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}</button>
          <div className="flex-1 text-center text-[13px] font-semibold tabular">{year}</div>
          <button className="u-press grid size-7 place-items-center rounded-md hover:bg-surface-2" onClick={() => setYear((y) => y + 1)} aria-label="next">{rtl ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}</button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, m) => {
            const v = `${year}-${String(m + 1).padStart(2, "0")}`;
            return (
              <button key={m} onClick={() => { onChange(v); setOpen(false); }}
                className={cn("u-press h-8 rounded-md text-[12.5px]", v === value ? "bg-accent font-semibold text-accent-fg" : "hover:bg-surface-2")}>
                {new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(year, m, 1))}
              </button>
            );
          })}
        </div>
      </Popover>
    </>
  );
}
