import { Check, ChevronDown, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, call } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/router";
import type { FieldDef } from "../../lib/session";
import { cn, fmtDate, fmtMonth, fmtNum, fmtNum2 } from "../../lib/utils";
import { Badge, toneOf } from "../ui/badge";
import { Switch } from "../ui/controls";
import { DatePicker, MonthPicker } from "../ui/datepicker";
import { Input, Textarea } from "../ui/input";
import { Popover, Select, type Opt } from "../ui/select";

/** Picker for employees or documents, searching the engine as you type. */
export function RefPicker({ kind, value, onChange, invalid, placeholder, size }: { kind: "employees" | "documents"; value: number | null; onChange: (v: number | null) => void; invalid?: boolean; placeholder?: string; size?: "sm" | "md" }) {
  const { to } = useI18n();
  const [opts, setOpts] = useState<Opt[]>([]);
  const [cur, setCur] = useState<Opt | null>(null);
  const map = (r: any): Opt => ({ value: String(r.id), label: r.label, sub: r.sub ?? undefined, hint: kind === "documents" ? to(r.hint) : r.hint ?? undefined });
  useEffect(() => {
    if (!value) { setCur(null); return; }
    if (cur?.value === String(value)) return;
    api.lookup(kind, "", [value]).then((r) => r[0] && setCur(map(r[0]))).catch(() => undefined);
  }, [value]); // eslint-disable-line
  const search = useMemo(() => {
    let t = 0;
    return (q: string) => { clearTimeout(t); t = window.setTimeout(() => api.lookup(kind, q).then((r) => setOpts(r.map(map))).catch(() => undefined), 140); };
  }, [kind]); // eslint-disable-line
  const all = cur && !opts.some((o) => o.value === cur.value) ? [cur, ...opts] : opts;
  return (
    <Select value={value ? String(value) : null} options={all} search onSearch={search} clearable invalid={invalid} placeholder={placeholder} size={size}
      onChange={(v) => { const o = all.find((x) => x.value === v) ?? null; setCur(o); onChange(v ? Number(v) : null); }} minWidth={320} />
  );
}

/** Free text with a dropdown of saved choices: pick one, or type a new value (it is kept for next time when the record is saved).
 *  ``builtIn`` values are stored as keys and shown translated. */
export function Combo({ value, onChange, suggestions, invalid, builtIn = [], placeholder }: {
  value: string; onChange: (v: string) => void; suggestions: string[]; invalid?: boolean; builtIn?: string[]; placeholder?: string;
}) {
  const { to, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useRef<HTMLInputElement>(null);
  const shown = builtIn.includes(value) ? to(value) : value ?? "";
  const all = useMemo(() => {
    const seen = new Set<string>();
    const out: { value: string; label: string }[] = [];
    for (const v of [...builtIn, ...suggestions]) if (v && !seen.has(v)) { seen.add(v); out.push({ value: v, label: builtIn.includes(v) ? to(v) : v }); }
    return out;
  }, [builtIn, suggestions, to]);
  const q = typing ? (shown || "").trim().toLowerCase() : "";
  const list = (q ? all.filter((o) => o.label.toLowerCase().includes(q)) : all).slice(0, 60);
  const exact = all.some((o) => o.label === (shown || "").trim());
  const set = (text: string) => {
    const hit = builtIn.find((k) => to(k) === text.trim());
    onChange(hit ?? text);
  };
  const pick = (v: string) => { onChange(v); setOpen(false); setTyping(false); };
  return (
    <>
      <div className="relative">
        <Input ref={ref} role="combobox" aria-expanded={open} aria-autocomplete="list" value={shown} invalid={invalid} placeholder={placeholder} className="pe-8"
          onChange={(e) => { set(e.target.value); setTyping(true); setOpen(true); setActive(-1); }}
          onFocus={() => { setTyping(false); setOpen(true); }} onClick={() => setOpen(true)}
          onBlur={() => { if (typeof value === "string" && value !== value.replace(/\s+/g, " ").trim()) onChange(value.replace(/\s+/g, " ").trim()); }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
            else if (e.key === "Tab") setOpen(false);
            else if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(list.length - 1, i + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
            else if (e.key === "Enter" && open && active >= 0 && list[active]) { e.preventDefault(); pick(list[active].value); }
          }} />
        <button type="button" tabIndex={-1} aria-label={t("a.more")} onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setTyping(false); setOpen((o) => !o); ref.current?.focus(); }}
          className="absolute inset-y-0 end-0 grid w-8 place-items-center text-muted hover:text-fg"><ChevronDown className="size-4" /></button>
      </div>
      <Popover anchor={ref} open={open && (list.length > 0 || (!!shown.trim() && !exact))} onClose={() => setOpen(false)}>
        <div className="max-h-64 overflow-y-auto p-1">
          {shown.trim() && !exact && (
            <div className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] text-muted"><Plus className="size-3.5 shrink-0 text-accent" />
              <span className="truncate">{t("list.newValue", { v: shown.trim() })}</span></div>
          )}
          {list.map((o, i) => (
            <button key={o.value} type="button" className={cn("flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-[13px] hover:bg-surface-2", i === active && "bg-surface-2")}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.value)}>
              <span className="min-w-0 flex-1 truncate">{o.label}</span>{o.value === value && <Check className="size-3.5 shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}

/** Saved choices for the text fields: job titles, specializations, universities, departments, paper names. */
let suggestCache: Promise<Record<string, string[]>> | null = null;
const listeners = new Set<(s: Record<string, string[]>) => void>();
export function useSuggestions() {
  const [s, setS] = useState<Record<string, string[]>>({});
  useEffect(() => {
    suggestCache = suggestCache ?? call("lists.get");
    suggestCache.then(setS).catch(() => (suggestCache = null));
    listeners.add(setS);
    return () => { listeners.delete(setS); };
  }, []);
  return s;
}
export const resetSuggestions = () => {
  suggestCache = call<Record<string, string[]>>("lists.get");
  suggestCache.then((s) => listeners.forEach((f) => f(s))).catch(() => (suggestCache = null));
};
/** Text fields whose values are kept as saved choices. */
export const LIST_KEYS = new Set(["job_title", "specialization", "university", "department", "division", "unit", "paper_type"]);

export function FieldInput({ f, value, onChange, invalid, suggestions }: { f: FieldDef; value: any; onChange: (v: any) => void; invalid?: boolean; suggestions?: Record<string, string[]> }) {
  const { to } = useI18n();
  switch (f.type) {
    case "longtext": return <Textarea value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value)} />;
    case "int": return <Input type="number" min={0} step={1} dir="ltr" value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
    case "money":
    case "percent":
      return <MoneyInput value={value} onChange={onChange} invalid={invalid} suffix={f.type === "percent" ? "%" : "IQD"} />;
    case "date": return <DatePicker value={value} onChange={onChange} invalid={invalid} />;
    case "month": return <MonthPicker value={value} onChange={onChange} className="w-full" />;
    case "select":
      return <Select value={value ?? null} invalid={invalid} clearable={!f.required} options={(f.options ?? []).map((o) => ({ value: o, label: to(o) }))} onChange={onChange} />;
    case "employee": return <RefPicker kind="employees" value={value ?? null} onChange={onChange} invalid={invalid} />;
    case "document": return <RefPicker kind="documents" value={value ?? null} onChange={onChange} invalid={invalid} />;
    case "bool": return <div className="flex h-9 items-center"><Switch checked={!!value} onChange={onChange} /></div>;
    case "combo": return <Combo value={value ?? ""} onChange={onChange} suggestions={suggestions?.[f.key] ?? []} builtIn={f.options} invalid={invalid} />;
    default:
      if (LIST_KEYS.has(f.key)) return <Combo value={value ?? ""} onChange={onChange} suggestions={suggestions?.[f.key] ?? []} invalid={invalid} />;
      if (["from_time", "to_time", "check_in", "check_out"].includes(f.key)) return <Input type="time" dir="ltr" value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value)} />;
      return <Input value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value)} dir={["email", "phone", "national_id", "emp_no", "doc_no", "serial_no"].includes(f.key) ? "ltr" : undefined} />;
  }
}

/** Arabic keyboards type ٠١٢…: read them as 012… */
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/٫/g, ".");

export function MoneyInput({ value, onChange, invalid, suffix }: { value: any; onChange: (v: number | null) => void; invalid?: boolean; suffix?: string }) {
  const [focus, setFocus] = useState(false);
  const [text, setText] = useState("");
  const shown = focus ? text : value === null || value === undefined || value === "" ? "" : fmtNum2(value);
  return (
    <div className="relative">
      <Input dir="ltr" inputMode="decimal" value={shown} invalid={invalid} onFocus={() => { setText(value === null || value === undefined ? "" : String(value)); setFocus(true); }} onBlur={() => setFocus(false)} className="tabular pe-12"
        onChange={(e) => {
          // keep what is typed until the field is left, so "12." can become "12.5"
          const v = latinDigits(e.target.value).replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
          setText(v); onChange(v === "" || v === "." ? null : Number(v));
        }} />
      {suffix && <span className="pointer-events-none absolute inset-y-0 end-3 grid place-items-center text-[11px] text-muted" dir="ltr">{suffix}</span>}
    </div>
  );
}

const STATUSY = new Set(["status", "kind", "leave_type", "doc_type", "direction", "role", "priority", "item_type", "file_status", "grade", "degree", "shift", "employment_type", "state"]);

/** How a value shows in a table cell. */
export function Cell({ f, row, k }: { f?: FieldDef; row: any; k: string }) {
  const { lang, to } = useI18n();
  const v = row[k];
  if (k === "employee_id" && row.employee_name) {
    return <a href={`#/employees/${v}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-accent hover:underline">{row.employee_name}</a>;
  }
  if ((k === "doc_id" || k === "related_doc_id") && row[k + "_label"]) {
    return <a href={`#/documents/${v}`} onClick={(e) => e.stopPropagation()} className="text-muted hover:text-accent hover:underline" dir="auto">{row[k + "_label"]}</a>;
  }
  if (v === null || v === undefined || v === "") return <span className="text-muted/60">—</span>;
  if (k === "state") return <Badge tone={toneOf(v)} dot>{to(v)}</Badge>;
  if (!f) return <span className="tabular">{typeof v === "number" ? fmtNum(v) : String(v)}</span>;
  switch (f.type) {
    case "date": return <span className="tabular">{fmtDate(v, lang)}</span>;
    case "month": return <span>{fmtMonth(v, lang)}</span>;
    case "money": return <span className="tabular" dir="ltr">{fmtNum(v)}</span>;
    case "percent": return <span className="tabular" dir="ltr">{v}%</span>;
    case "bool": return v ? <Check className="size-4 text-success" /> : <span className="text-muted/60">—</span>;
    case "select": return STATUSY.has(k) && k !== "degree" ? <Badge tone={toneOf(v)} dot={k === "status"}>{to(v)}</Badge> : <span>{to(v)}</span>;
    case "int": return <span className="tabular">{v}</span>;
    case "combo": return <span className="block max-w-[340px] truncate"><bdi>{to(v)}</bdi></span>;
    default: return <span className={cn("block max-w-[340px] truncate", k === "full_name" && "font-medium")}><bdi>{String(v)}</bdi></span>;
  }
}

export function EmployeeLink({ id, name }: { id: number; name: string }) {
  return <button className="font-medium hover:text-accent hover:underline" onClick={() => navigate("employees", id)}>{name}</button>;
}
