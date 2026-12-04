import { CircleCheck, CircleX, LogIn, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EmployeeLink } from "../components/records/fields";
import { KindView } from "../components/records/KindView";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, PageHeader } from "../components/ui/card";
import { Checkbox, Segmented, Switch } from "../components/ui/controls";
import { MonthPicker } from "../components/ui/datepicker";
import { Input } from "../components/ui/input";
import { SkeletonRows, Tabs } from "../components/ui/misc";
import { Select } from "../components/ui/select";
import { DataTable, type Col } from "../components/ui/table";
import { useToast } from "../components/ui/toast";
import { call } from "../lib/engine";
import { errorText, useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { cn, debounce, fmtMonth, fmtNum, shiftMonth, thisMonth } from "../lib/utils";
import { idFrom } from "./_simple";

export default function Leaves({ route }: { route: string[] }) {
  const { t } = useI18n();
  const tab = route[1] === "balances" ? "balances" : route[1] === "limits" ? "limits" : "requests";
  return (
    <>
      <PageHeader title={t("lv.title")} subtitle={t("lv.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("leaves", v === "requests" ? "" : v)} className="mb-5"
        tabs={[{ value: "requests", label: t("lv.requests") }, { value: "balances", label: t("lv.balances") }, { value: "limits", label: t("lim.tab") }]} />
      {tab === "requests" ? <Requests route={route} /> : tab === "balances" ? <Balances /> : <Limits />}
    </>
  );
}

const LIMIT_TYPES = ["ordinary", "special", "sick", "study", "maternity", "unpaid"];

/** Leave limit and hourly leave: the rules, and what each employee's leave of a month takes from the next salary. */
function Limits() {
  const { t, to, tf, lang } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const admin = can("admin", "write");
  const [month, setMonth] = useState(shiftMonth(thisMonth(), -1));
  const [only, setOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lv, setLv] = useState<any>(null);
  const { data, loading, reload } = useAsync<any>(() => call("leave.usage", { month, only }), [month, only]);
  useEffect(() => { if (data && !dirty) setLv(data.rules); }, [data]); // eslint-disable-line
  const put = (k: string, v: any) => { setDirty(true); setLv((x: any) => ({ ...x, [k]: v })); };
  const save = async () => {
    setBusy(true);
    try { await call("rules.save", { rules: { leave: lv } }); setDirty(false); toast.success(t("set.rulesSaved")); reload(); } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  const num = (k: string, w = "w-24") => (
    <Input type="number" min={0} step="any" dir="ltr" disabled={!admin} className={w} value={lv?.[k] ?? ""} onChange={(e) => put(k, e.target.value === "" ? 0 : Number(e.target.value))} />
  );
  const cols: Col<any>[] = [
    { key: "full_name", label: t("c.employee"), render: (r) => <EmployeeLink id={r.id} name={r.full_name} /> },
    { key: "department", label: tf("department") },
    { key: "days", label: t("lim.colDays"), align: "end", render: (r) => <span className="tabular">{r.days}{r.limit !== null ? <span className="text-muted"> / {r.limit}</span> : null}</span> },
    { key: "excess", label: t("lim.colExcess"), align: "end", render: (r) => r.excess ? <Badge tone="danger">{t("lv.days", { n: r.excess })}</Badge> : <span className="text-muted/60">—</span> },
    { key: "hourly", label: t("lim.colHourly"), align: "end", render: (r) => <span className="tabular">{r.hourly || "—"}</span> },
    { key: "hourlyDays", label: t("lim.colHourlyDays"), align: "end", render: (r) => r.hourlyDays ? <Badge tone="warning">{t("lv.days", { n: r.hourlyDays })}</Badge>
      : r.hourlyLeft ? <span className="text-[12px] text-muted">{t("lim.carry", { n: r.hourlyLeft })}</span> : <span className="text-muted/60">—</span> },
    { key: "deduction", label: t("lim.colDeduction", { m: data ? fmtMonth(data.payMonth, lang) : "" }), align: "end",
      render: (r) => r.deduction ? <span className="font-semibold tabular text-danger" dir="ltr">{fmtNum(r.deduction)}</span> : <span className="text-muted/60">—</span> },
  ];
  if (!lv) return <SkeletonRows />;
  const off = (on: boolean) => cn("transition-opacity", !on && "pointer-events-none opacity-40");
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("lim.limitTitle")} description={t("lim.limitHint")} actions={<Switch checked={!!lv.limitEnabled} disabled={!admin} onChange={(v) => put("limitEnabled", v)} />} />
          <div className={cn("space-y-4 p-5", off(!!lv.limitEnabled))}>
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span>{t("lim.allowed")}</span>{num("limitDays")}<span>{t("lim.daysEach")}</span>
              <Segmented size="sm" value={lv.limitPeriod} onChange={(v) => put("limitPeriod", v)} options={[{ value: "month", label: t("lim.month") }, { value: "year", label: t("lim.year") }]} />
            </div>
            <div>
              <div className="mb-2 text-[12.5px] text-muted">{t("lim.types")}</div>
              <div className="flex flex-wrap gap-1.5">
                {LIMIT_TYPES.map((k) => {
                  const on = (lv.limitTypes ?? []).includes(k);
                  return (
                    <button key={k} disabled={!admin} onClick={() => put("limitTypes", on ? lv.limitTypes.filter((x: string) => x !== k) : [...(lv.limitTypes ?? []), k])}
                      className={cn("u-press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px]", on ? "border-transparent bg-accent-soft font-medium text-accent-strong" : "border-border-strong text-muted hover:text-fg")}>
                      {on && <CircleCheck className="size-3.5" />}{to(k)}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span>{t("lim.excessIs")}</span>
              <Segmented size="sm" value={lv.excessMode} onChange={(v) => put("excessMode", v)} options={[{ value: "daily", label: t("lim.daily") }, { value: "fixed", label: t("lim.fixed") }]} />
              {lv.excessMode === "fixed" && <>{num("excessAmount", "w-32")}<span className="text-muted">{t("lim.perDay")}</span></>}
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("lim.hourlyTitle")} description={t("lim.hourlyHint")} actions={<Switch checked={lv.hourlyEnabled !== false} disabled={!admin} onChange={(v) => put("hourlyEnabled", v)} />} />
          <div className={cn("space-y-4 p-5", off(lv.hourlyEnabled !== false))}>
            <Segmented value={lv.hourlyMode} onChange={(v) => put("hourlyMode", v)} options={[{ value: "days", label: t("lim.hDays") }, { value: "amount", label: t("lim.hAmount") }]} />
            {lv.hourlyMode === "amount" ? (
              <div className="flex flex-wrap items-center gap-3 text-[13px]"><span>{t("lim.hEach")}</span>{num("hourlyAmount", "w-32")}<span className="text-muted">IQD</span></div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 text-[13px]"><span>{t("lim.hEvery")}</span>{num("hourlyPerDay")}<span>{t("lim.hMakeDay")}</span></div>
            )}
            <div className="flex flex-wrap items-center gap-3 text-[13px]"><span>{t("lim.hFree")}</span>{num("hourlyFree")}<span className="text-muted">{t("lim.hFreeHint")}</span></div>
          </div>
        </Card>
      </div>
      {admin && (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2.5">
          <span className="flex-1 text-[12.5px] text-muted">{t("lim.nextMonth")}</span>
          <Button variant="primary" loading={busy} disabled={!dirty} onClick={save}><Save />{t("a.save")}</Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[13px] font-medium">{t("lim.usageFor")}</span>
        <MonthPicker value={month} onChange={(v) => v && setMonth(v)} />
        <Checkbox checked={only} onChange={setOnly} label={t("lim.onlyOver")} />
        <span className="ms-auto text-[12.5px] text-muted">{t("c.records", { n: data?.rows.length ?? 0 })}</span>
      </div>
      {loading && !data ? <SkeletonRows /> : (
        <Card className="overflow-hidden">
          <DataTable cols={cols} rows={data?.rows ?? []} onOpen={(r) => navigate("employees", r.id)}
            empty={<div className="py-10 text-center text-[13px] text-muted">{t("lim.none")}</div>} />
        </Card>
      )}
    </div>
  );
}

function Requests({ route }: { route: string[] }) {
  const { t } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const [key, setKey] = useState(0);
  const act = async (method: string, params: Record<string, unknown>, msg = t("c.saved")) => {
    try { await call(method, params); setKey((k) => k + 1); toast.success(msg); } catch (e) { toast.error(errorText(t, e)); }
  };
  return (
    <KindView kind="leaves" openId={idFrom(route)} reloadKey={key} dateRange
      rowClass={(r) => (r.status === "pending" ? "[&_td:first-child]:shadow-[inset_3px_0_0_var(--warning)]" : undefined)}
      extraMenu={(r) => !can("hr", "write") ? [] : [
        ...(r.status !== "approved" ? [{ label: t("a.approve"), icon: CircleCheck, run: () => void act("leave.decide", { id: r.id, status: "approved" }) }] : []),
        ...(r.status === "pending" ? [{ label: t("a.reject"), icon: CircleX, danger: true, run: () => void act("leave.decide", { id: r.id, status: "rejected" }) }] : []),
        ...(r.status === "approved" && !r.resumed_date ? [{ label: t("lv.resume"), icon: LogIn, run: () => void act("leave.resume", { id: r.id }, t("lv.resumed")) }] : []),
      ]} />
  );
}

function Balances() {
  const { t, to, tf } = useI18n();
  const y = new Date().getFullYear();
  const [year, setYear] = useState(String(y));
  const [q, setQ] = useState("");
  const [qLive, setQLive] = useState("");
  const setQd = useMemo(() => debounce(setQ, 250), []);
  const { data, loading } = useAsync<any[]>(() => call("leave.balances", { year: Number(year), q }), [year, q]);
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: "full_name", desc: false });
  const cell = (b: any, over = false) => (
    <span className={cn("tabular", over && "font-semibold text-danger")}>{b.remaining ?? "—"}<span className="text-muted"> / {b.entitled}</span>
      {b.pending ? <span className="ms-1 text-[11px] text-warning">(+{b.pending})</span> : null}</span>
  );
  const cols: Col<any>[] = [
    { key: "full_name", label: t("c.employee"), render: (r) => <EmployeeLink id={r.id} name={r.full_name} /> },
    { key: "department", label: tf("department") },
    { key: "carried", label: t("lv.carried"), align: "end", render: (r) => <span className="tabular">{r.carried}</span> },
    { key: "ordinary", label: to("ordinary"), render: (r) => cell(r.ordinary, r.over) },
    { key: "sick", label: to("sick"), render: (r) => cell(r.sick) },
    { key: "special", label: to("special"), render: (r) => cell(r.special) },
    { key: "unpaid", label: to("unpaid"), align: "end", render: (r) => <span className="tabular">{t("lv.days", { n: r.unpaid.used })}</span> },
    { key: "over", label: "", sortable: false, render: (r) => r.over ? <Badge tone="danger" dot>{t("lv.over")}</Badge> : null },
  ];
  const rows = useMemo(() => {
    const l = [...(data ?? [])];
    const v = (r: any) => (typeof r[sort.key] === "object" && r[sort.key] ? r[sort.key].remaining ?? r[sort.key].used : r[sort.key]);
    l.sort((a, b) => { const x = v(a), z = v(b); const c = typeof x === "number" ? x - z : String(x ?? "").localeCompare(String(z ?? ""), "ar"); return sort.desc ? -c : c; });
    return l;
  }, [data, sort]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input value={qLive} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }} placeholder={t("a.search")} className="w-64" />
        <Select value={year} onChange={(v) => setYear(v ?? String(y))} options={[y + 1, y, y - 1, y - 2, y - 3].map((n) => ({ value: String(n), label: String(n) }))} className="w-28" />
        <span className="ms-auto text-[12.5px] text-muted">{t("c.records", { n: rows.length })}</span>
      </div>
      {loading && !data ? <SkeletonRows /> : (
        <Card className="overflow-hidden">
          <DataTable cols={cols} rows={rows} sort={sort} onSort={(k) => setSort((s) => ({ key: k, desc: s.key === k ? !s.desc : false }))}
            onOpen={(r) => navigate("employees", r.id)} />
        </Card>
      )}
    </>
  );
}
