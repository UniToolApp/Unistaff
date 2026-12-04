import { Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, call } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/router";
import type { FieldDef } from "../../lib/session";
import { cn, fmtDate, fmtMonth, fmtNum } from "../../lib/utils";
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

/** Text input with suggestions from existing values (department, job title…). */
export function Combo({ value, onChange, suggestions, invalid }: { value: string; onChange: (v: string) => void; suggestions: string[]; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const list = suggestions.filter((s) => s !== value && s.toLowerCase().includes((value || "").toLowerCase())).slice(0, 8);
  return (
    <>
      <Input ref={ref} value={value ?? ""} invalid={invalid} onChange={(e) => { onChange(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); } }} />
      <Popover anchor={ref} open={open && list.length > 0} onClose={() => setOpen(false)}>
        <div className="max-h-56 overflow-y-auto p-1">
          {list.map((s) => (
            <button key={s} className="flex w-full rounded-md px-2.5 py-1.5 text-start text-[13px] hover:bg-surface-2" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange(s); setOpen(false); }}>{s}</button>
          ))}
        </div>
      </Popover>
    </>
  );
}

let suggestCache: Promise<Record<string, string[]>> | null = null;
export function useSuggestions() {
  const [s, setS] = useState<Record<string, string[]>>({});
  useEffect(() => {
    suggestCache = suggestCache ?? call("employees.departments");
    suggestCache.then(setS).catch(() => (suggestCache = null));
  }, []);
  return s;
}
export const resetSuggestions = () => { suggestCache = null; };

export function FieldInput({ f, value, onChange, invalid, suggestions }: { f: FieldDef; value: any; onChange: (v: any) => void; invalid?: boolean; suggestions?: Record<string, string[]> }) {
  const { to } = useI18n();
  switch (f.type) {
    case "longtext": return <Textarea value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value)} />;
    case "int": return <Input type="number" dir="ltr" value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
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
    default:
      if (suggestions && suggestions[f.key]?.length) return <Combo value={value ?? ""} onChange={onChange} suggestions={suggestions[f.key]} invalid={invalid} />;
      return <Input value={value ?? ""} invalid={invalid} onChange={(e) => onChange(e.target.value)} dir={["email", "phone", "national_id", "emp_no", "doc_no", "serial_no"].includes(f.key) ? "ltr" : undefined} />;
  }
}

export function MoneyInput({ value, onChange, invalid, suffix }: { value: any; onChange: (v: number | null) => void; invalid?: boolean; suffix?: string }) {
  const [focus, setFocus] = useState(false);
  const shown = focus ? (value ?? "") : value === null || value === undefined || value === "" ? "" : fmtNum(value);
  return (
    <div className="relative">
      <Input dir="ltr" inputMode="decimal" value={shown} invalid={invalid} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} className="tabular pe-12"
        onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ""); onChange(v === "" ? null : Number(v)); }} />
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
    default: return <span className={cn("block max-w-[340px] truncate", k === "full_name" && "font-medium")} dir="auto">{String(v)}</span>;
  }
}

export function EmployeeLink({ id, name }: { id: number; name: string }) {
  return <button className="font-medium hover:text-accent hover:underline" onClick={() => navigate("employees", id)}>{name}</button>;
}
