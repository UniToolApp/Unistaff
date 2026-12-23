import { ChartColumn, FileSpreadsheet, FileText, Play } from "lucide-react";
import { Analytics } from "./Analytics";
import { useEffect, useMemo, useState } from "react";
import { useSuggestions } from "../components/records/fields";
import { Button } from "../components/ui/button";
import { Card, PageHeader } from "../components/ui/card";
import { Field, Segmented } from "../components/ui/controls";
import { DatePicker, MonthPicker } from "../components/ui/datepicker";
import { EmptyState, SkeletonRows } from "../components/ui/misc";
import { Select } from "../components/ui/select";
import { useToast } from "../components/ui/toast";
import { call } from "../lib/engine";
import { errorText, useI18n, type Lang } from "../lib/i18n";
import { useJob } from "../lib/job";
import { navigate } from "../lib/router";
import { useAsync } from "../lib/useAsync";
import { useSession } from "../lib/session";
import { cn, fmtDate, fmtNum, thisMonth } from "../lib/utils";

const MONEY = new Set(["nominal", "allowances", "rewards", "gross", "deductions", "net", "amount", "nominal_salary", "new_salary", "old_salary", "installment", "paid", "remaining"]);
const FIXED_OPTIONS: Record<string, string[]> = { shift: ["morning", "evening"], state: ["active", "ended"] };

export default function Reports({ route }: { route: string[] }) {
  const { t, tr, tf, to, lang } = useI18n();
  const { schema } = useSession();
  const toast = useToast();
  const lists = useSuggestions();
  const job = useJob();
  const { data: list } = useAsync<any[]>(() => call("reports.list"), []);
  const name = route[1] ?? null;
  const def = list?.find((r) => r.name === name);
  const [params, setParams] = useState<Record<string, any>>({});
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [outLang, setOutLang] = useState<Lang>(lang);
  useEffect(() => { setParams({ month: thisMonth(), year: String(new Date().getFullYear()) }); setRes(null); }, [name]);
  const run = async () => {
    if (!name) return;
    setBusy(true);
    try { setRes(await call("reports.run", { name, params: clean(params) })); } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  useEffect(() => { if (def) void run(); }, [def?.name]); // eslint-disable-line
  const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([k, v]) => v !== null && v !== "" && def?.params.includes(k)).map(([k, v]) => [k, k === "year" ? Number(v) : v]));
  const kindOptions = useMemo(() => {
    const k = name === "promotions" ? "promotions" : name === "transfers" ? "transfers" : name === "training" ? "training" : null;
    return (k && schema[k]?.fields.find((f) => f.key === "kind")?.options) || [];
  }, [name, schema]);
  const exp = (format: "xlsx" | "pdf") => job.exportFile({ method: "reports.export", params: { name, params: clean(params), format, lang: outLang }, name: tr(name!), ext: format });
  const groups = useMemo(() => {
    const g: Record<string, any[]> = {};
    for (const r of list ?? []) (g[r.group] ??= []).push(r);
    return g;
  }, [list]);
  const param = (p: string) => {
    const set = (v: any) => setParams((x) => ({ ...x, [p]: v }));
    const label = p === "date_from" ? t("c.from") : p === "date_to" ? t("c.to") : p === "month" ? t("c.month") : p === "year" ? t("c.year") : tf(p);
    let el;
    if (p === "date_from" || p === "date_to") el = <DatePicker value={params[p]} onChange={set} />;
    else if (p === "month") el = <MonthPicker value={params[p]} onChange={set} />;
    else if (p === "year") { const y = new Date().getFullYear(); el = <Select value={params[p]} onChange={set} options={[y + 1, y, y - 1, y - 2, y - 3].map((n) => ({ value: String(n), label: String(n) }))} />; }
    else if (p === "kind") el = <Select value={params[p]} onChange={set} clearable placeholder={t("c.all")} options={kindOptions.map((o: string) => ({ value: o, label: to(o) }))} />;
    else if (optionsOf(p)) el = <Select value={params[p]} onChange={set} clearable placeholder={t("c.all")} options={optionsOf(p)!.map((o) => ({ value: o, label: to(o) }))} />;
    else if (p === "department") el = <Select value={params[p]} onChange={set} clearable search placeholder={t("c.all")} options={(lists.department ?? []).map((o) => ({ value: o, label: o }))} />;
    else el = <input className="h-9 rounded-md border border-border bg-surface px-3 text-[13px]" value={params[p] ?? ""} onChange={(e) => set(e.target.value)} />;
    return <Field key={p} label={label} className="w-48">{el}</Field>;
  };
  const optionsOf = (p: string): string[] | undefined => FIXED_OPTIONS[p]
    ?? (name === "leaves" ? schema.leaves : schema.employees)?.fields.find((f) => f.key === p)?.options ?? undefined;
  const cellVal = (c: string, v: any) => {
    if (v === null || v === undefined || v === "") return "";
    if (c === "year" || c === "emp_no") return <span className="tabular">{String(v)}</span>;
    if (MONEY.has(c) || typeof v === "number") return <span className="tabular" dir="ltr">{fmtNum(v)}</span>;
    if (c === "section" || c === "item" || (c === "value" && typeof v === "string")) return tr(v);
    if (/date$|^date_|^date$/.test(c) && typeof v === "string" && /^\d{4}-\d\d-\d\d/.test(v)) return fmtDate(v, lang);
    return to(v) || String(v);
  };
  return (
    <>
      <PageHeader title={t("rep.title")} subtitle={t("rep.sub")} />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <nav className="space-y-5">
          <button onClick={() => navigate("reports", "analytics")}
            className={cn("flex w-full items-center gap-2 rounded-md px-3 py-2 text-start text-[13px] font-semibold transition-colors", name === "analytics" ? "bg-accent-soft text-accent-strong" : "hover:bg-surface-2")}>
            <ChartColumn className="size-4" />{t("an.title")}</button>
          {Object.entries(groups).map(([g, rs]) => (
            <div key={g}>
              <div className="mb-1.5 px-3 text-[11.5px] font-semibold text-muted">{g === "finance" ? t("group.finance") : t("group.affairs")}</div>
              {rs.map((r) => (
                <button key={r.name} onClick={() => navigate("reports", r.name)}
                  className={cn("block w-full rounded-md px-3 py-1.5 text-start text-[13px] transition-colors", r.name === name ? "bg-accent-soft font-semibold text-accent-strong" : "hover:bg-surface-2")}>{tr(r.name)}</button>
              ))}
            </div>
          ))}
        </nav>
        <div className="min-w-0">
          {name === "analytics" ? <Analytics /> : !def ? <EmptyState title={t("rep.pick")} /> : (
            <>
              <div className="mb-4 flex flex-wrap items-end gap-3">
                {def.params.map(param)}
                <Button variant="primary" loading={busy} onClick={run}><Play />{t("rep.run")}</Button>
                <div className="ms-auto flex items-center gap-2">
                  <Segmented size="sm" value={outLang} onChange={setOutLang} options={[{ value: "ar", label: t("c.arabic") }, { value: "en", label: t("c.english") }]} />
                  <Button disabled={!res} onClick={() => void exp("xlsx")}><FileSpreadsheet />{t("a.exportExcel")}</Button>
                  <Button disabled={!res} onClick={() => void exp("pdf")}><FileText />{t("a.exportPdf")}</Button>
                </div>
              </div>
              {busy && !res ? <SkeletonRows /> : res && (
                <Card className="u-fade overflow-hidden">
                  <div className="flex items-center gap-3 border-b border-border px-5 py-3">
                    <span className="font-semibold">{tr(name!)}</span>
                    {res.subtitle && <span className="text-[12.5px] text-muted">{res.subtitle}</span>}
                    <span className="ms-auto text-[12.5px] text-muted">{t("c.records", { n: res.rows.length })}</span>
                  </div>
                  {!res.rows.length ? <EmptyState small title={t("c.noResults")} /> : (
                    <div className="max-h-[max(320px,calc(100*var(--vh)-330px-var(--dock-h)))] overflow-auto">
                      <table className="w-full text-[13px]">
                        <thead className="sticky top-0 z-10 bg-surface-2 text-[12px] text-muted"><tr>
                          <th className="w-10 px-3 py-2 text-start font-semibold">#</th>
                          {res.columns.map((c: string) => <th key={c} className={cn("whitespace-nowrap px-3 py-2 font-semibold", MONEY.has(c) ? "text-end" : "text-start")}>{tr(c)}</th>)}
                        </tr></thead>
                        <tbody>
                          {res.rows.map((r: any, i: number) => (
                            <tr key={i} className={cn("border-t hover:bg-surface-2/50", name === "monthly_summary" && i > 0 && res.rows[i - 1].section !== r.section ? "border-border-strong" : "border-border")}>
                              <td className="px-3 py-2 text-muted tabular">{i + 1}</td>
                              {res.columns.map((c: string) => <td key={c} className={cn("whitespace-nowrap px-3 py-2", MONEY.has(c) && "text-end")}>{cellVal(c, r[c])}</td>)}
                            </tr>
                          ))}
                        </tbody>
                        {res.totals && (
                          <tfoot className="sticky bottom-0 bg-surface-2 font-semibold"><tr>
                            <td className="px-3 py-2">{t("c.total")}</td>
                            {res.columns.map((c: string) => <td key={c} className={cn("px-3 py-2", MONEY.has(c) && "text-end")}>{res.totals[c] !== undefined ? cellVal(c, res.totals[c]) : ""}</td>)}
                          </tr></tfoot>
                        )}
                      </table>
                    </div>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
