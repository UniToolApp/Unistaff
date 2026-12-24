import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { cn, fmtDate, fmtMonth, isoDate, today, validDate } from "../../lib/utils";
import { Popover } from "./select";

const NAV = "u-press grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg [&_svg]:size-4";
/** Accepts 2026-5-3, 2026/05/03 and 3/5/2026 as typed. */
function readTyped(s: string): string | null {
  const p = (x: string) => x.padStart(2, "0");
  let m = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*$/.exec(s);
  const v = m ? `${m[1]}-${p(m[2])}-${p(m[3])}` : (m = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\s*$/.exec(s)) ? `${m[3]}-${p(m[2])}-${p(m[1])}` : "";
  return validDate(v) ? v : null;
}

export function DatePicker({ value, onChange, invalid, disabled, placeholder, className, size = "md" }: {
  value: string | null | undefined; onChange: (v: string | null) => void; invalid?: boolean; disabled?: boolean; placeholder?: string; className?: string; size?: "sm" | "md";
}) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const base = value && validDate(value) ? new Date(value + "T00:00:00") : new Date();
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() });
  const [typed, setTyped] = useState("");
  const locale = lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
  const monthName = new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date(2024, view.m, 1));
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
      <button ref={btn} type="button" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} aria-invalid={invalid || undefined}
        onClick={() => { setView({ y: base.getFullYear(), m: base.getMonth() }); setTyped(value ?? ""); setOpen((o) => !o); }}
        className={cn("inline-flex items-center justify-between gap-2 rounded-md border border-border-strong bg-surface px-3 text-start text-fg transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 aria-[invalid=true]:border-danger", "w-full",
          size === "sm" ? "h-8 text-sm" : "h-9 text-sm", open && "border-accent ring-2 ring-ring/30", className)}>
        <span className={cn("min-w-0 flex-1 truncate tabular", !value && "text-muted")}>{value ? (size === "sm" ? fmtDate(value, lang) : new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(base)) : placeholder ?? "—"}</span>
        {value && !disabled && <span role="button" aria-label={t("a.clear")} onClick={(e) => { e.stopPropagation(); onChange(null); }} className="text-muted hover:text-fg"><X className="size-3.5" /></span>}
        <CalendarDays className="size-4 shrink-0 text-muted" />
      </button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} minWidth={280} className="rounded-xl p-3">
        <div className="mb-2 flex items-center gap-0.5">
          <button type="button" className={NAV} onClick={() => move(-12)} aria-label={t("cal.prevYear")} title={t("cal.prevYear")}>{rtl ? <ChevronsRight /> : <ChevronsLeft />}</button>
          <button type="button" className={NAV} onClick={() => move(-1)} aria-label={t("cal.prevMonth")}>{rtl ? <ChevronRight /> : <ChevronLeft />}</button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 text-sm font-semibold" aria-live="polite">
            <span className="truncate">{monthName}</span>
            <input type="number" dir="ltr" aria-label={t("c.year")} value={view.y || ""} min={1900} max={2100}
              onChange={(e) => { const y = Number(e.target.value); setView((v) => ({ ...v, y })); }}
              className="h-7 w-14 rounded-md border border-transparent bg-transparent text-center tabular outline-none hover:border-border focus:border-accent" />
          </div>
          <button type="button" className={NAV} onClick={() => move(1)} aria-label={t("cal.nextMonth")}>{rtl ? <ChevronLeft /> : <ChevronRight />}</button>
          <button type="button" className={NAV} onClick={() => move(12)} aria-label={t("cal.nextYear")} title={t("cal.nextYear")}>{rtl ? <ChevronsLeft /> : <ChevronsRight />}</button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {wd.map((w, i) => <div key={i} className="py-1 text-2xs font-medium text-muted">{w}</div>)}
          {days.map((d, i) => {
            if (!d) return <div key={i} />;
            const v = isoDate(d);
            return (
              <button key={i} type="button" aria-current={v === td ? "date" : undefined} aria-pressed={v === value} onClick={() => pick(v)}
                className={cn("tabular h-8 rounded-md text-xs transition-colors hover:bg-surface-2", v === td && "font-bold text-accent-strong", v === value && "bg-accent text-accent-fg hover:bg-accent-hover")}>
                {d.getDate()}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
          <input dir="ltr" value={typed} placeholder="YYYY-MM-DD" aria-invalid={(!!typed && !readTyped(typed)) || undefined}
            onChange={(e) => { setTyped(e.target.value); const v = readTyped(e.target.value); if (v) { onChange(v); setView({ y: Number(v.slice(0, 4)), m: Number(v.slice(5, 7)) - 1 }); } }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const v = readTyped(typed); if (v) pick(v); } }}
            className="h-7 min-w-0 flex-1 rounded-md border border-border-strong aria-[invalid=true]:border-danger bg-surface px-2 text-xs tabular outline-none focus:border-accent" />
          <button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-accent-strong hover:bg-accent-soft" onClick={() => pick(td)}>{t("c.today")}</button>
        </div>
      </Popover>
    </>
  );
}

export function MonthPicker({ value, onChange, className, size = "md" }: { value: string | null | undefined; onChange: (v: string | null) => void; className?: string; size?: "sm" | "md" }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const [year, setYear] = useState(() => Number((value || today()).slice(0, 4)));
  const locale = lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
  const rtl = lang === "ar";
  return (
    <>
      <button ref={btn} type="button" onClick={() => { setYear(Number((value || today()).slice(0, 4))); setOpen((o) => !o); }}
        className={cn("inline-flex items-center justify-between gap-2 rounded-md border border-border-strong bg-surface px-3 text-start text-fg transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 aria-[invalid=true]:border-danger",
          size === "sm" ? "h-8 text-sm" : "h-9 text-sm", open && "border-accent ring-2 ring-ring/30", className)}>
        <span className="min-w-0 flex-1 truncate">{value ? fmtMonth(value, lang) : "—"}</span>
        <CalendarDays className="size-4 shrink-0 text-muted" />
      </button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} minWidth={250} className="rounded-xl p-3">
        <div className="mb-2 flex items-center">
          <button type="button" className="u-press grid size-7 place-items-center rounded-md hover:bg-surface-2" onClick={() => setYear((y) => y - 1)} aria-label={t("cal.prevYear")}>{rtl ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}</button>
          <div className="flex-1 text-center text-sm font-semibold tabular">{year}</div>
          <button type="button" className="u-press grid size-7 place-items-center rounded-md hover:bg-surface-2" onClick={() => setYear((y) => y + 1)} aria-label={t("cal.nextYear")}>{rtl ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}</button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, m) => {
            const v = `${year}-${String(m + 1).padStart(2, "0")}`;
            return (
              <button key={m} type="button" onClick={() => { onChange(v); setOpen(false); }}
                className={cn("u-press h-8 rounded-md text-xs", v === value ? "bg-accent font-semibold text-accent-fg" : "hover:bg-surface-2")}>
                {new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(year, m, 1))}
              </button>
            );
          })}
        </div>
      </Popover>
    </>
  );
}
