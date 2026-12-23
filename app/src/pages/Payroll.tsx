import { Calculator, CircleAlert, FileSpreadsheet, FileText, IdCard, ListTree, Lock, LockOpen, Moon, Pencil, Sun, Trash } from "lucide-react";
import { useMemo, useState } from "react";
import { EmployeeLink } from "../components/records/fields";
import { KindView } from "../components/records/KindView";
import { SalaryEditor } from "../components/records/SalaryEditor";
import { useMenu } from "../components/ui/menu";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, PageHeader, Stat } from "../components/ui/card";
import { Segmented } from "../components/ui/controls";
import { MonthPicker } from "../components/ui/datepicker";
import { Dialog, useConfirm } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { CountUp, EmptyState, SkeletonRows, Tabs } from "../components/ui/misc";
import { DataTable, type Col } from "../components/ui/table";
import { useToast } from "../components/ui/toast";
import { call } from "../lib/engine";
import { errorText, useI18n, type Key } from "../lib/i18n";
import { useJob } from "../lib/job";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { cn, debounce, fmtDateTime, fmtMonth, fmtNum, logVal, shiftMonth, thisMonth } from "../lib/utils";

const money = (v: unknown, strong = false) => <span className={cn("tabular", strong && "font-semibold")} dir="ltr">{fmtNum(v)}</span>;

export default function Payroll({ route }: { route: string[] }) {
  const { t } = useI18n();
  const tab = (["sheet", "items", "compare", "log"] as const).find((x) => x === route[1]) ?? "sheet";
  return (
    <>
      <PageHeader title={t("pay.title")} subtitle={t("pay.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("payroll", v)} className="mb-5"
        tabs={[{ value: "sheet", label: t("pay.sheet") }, { value: "items", label: t("pay.items") }, { value: "compare", label: t("pay.compare") }, { value: "log", label: t("pay.log") }]} />
      {tab === "sheet" && <Sheet />}
      {tab === "items" && <KindView kind="payroll_items" openId={route[2] && /^\d+$/.test(route[2]) ? Number(route[2]) : null} />}
      {tab === "compare" && <Compare />}
      {tab === "log" && <Log />}
    </>
  );
}

function Sheet() {
  const { t, to, tf, lang } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const job = useJob();
  const [month, setMonth] = useState(thisMonth());
  const [shift, setShift] = useState<"" | "morning" | "evening">("");
  const [q, setQ] = useState("");
  const [qLive, setQLive] = useState("");
  const setQd = useMemo(() => debounce(setQ, 250), []);
  const { data, loading, error, reload } = useAsync<any>(() => call("payroll.get", { month, shift, q }), [month, shift, q]);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<any>(null);
  const [editEmp, setEditEmp] = useState<number | null>(null);
  const openMenu = useMenu();
  const run = data?.run;
  const approved = run?.status === "approved";
  const writable = can("finance", "write");
  const act = async (method: string, msg?: string) => {
    setBusy(method);
    // read the sheet again afterwards: the shift and the search stay applied
    try { await call(method, { month }); if (msg) toast.success(msg); }
    catch (e) { toast.error(errorText(t, e)); } finally { await reload(); setBusy(null); }
  };
  const tot = data?.totals;
  const cols: Col<any>[] = [
    { key: "employee_name", label: t("c.employee"), render: (r) => <EmployeeLink id={r.employee_id} name={r.employee_name} /> },
    { key: "shift", label: "", render: (r) => <Badge tone={r.shift === "evening" ? "warning" : "neutral"}>{r.shift === "evening" ? <Moon className="size-3" /> : <Sun className="size-3" />}{to(r.shift)}</Badge> },
    { key: "grade", label: "", render: (r) => r.grade != null ? <span className="tabular text-muted">{r.grade}/{r.stage ?? "—"}</span> : null },
    { key: "nominal", label: "", align: "end", render: (r) => money(r.nominal) },
    { key: "allowances", label: "", align: "end", render: (r) => money(r.allowances) },
    { key: "rewards", label: "", align: "end", render: (r) => money(r.rewards) },
    { key: "gross", label: "", align: "end", render: (r) => money(r.gross) },
    { key: "deductions", label: "", align: "end", render: (r) => <span className="text-danger">{money(r.deductions)}</span> },
    { key: "net", label: "", align: "end", render: (r) => money(r.net, true) },
  ];
  for (const c of cols) if (!c.label && c.key !== "employee_name") c.label = c.key === "grade" ? `${tf("grade")}/${tf("stage")}` : tf(c.key);
  const exp = (format: "xlsx" | "pdf") => job.exportFile({ method: "reports.export", params: { name: "payroll", params: { month, shift }, format, lang }, name: `${t("pay.sheet")} ${month}`, ext: format });
  const byShift = tot?.byShift ?? {};
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <MonthPicker value={month} onChange={(v) => setMonth(v ?? thisMonth())} />
        {run && <Badge tone={approved ? "success" : "warning"} dot>{approved ? t("pay.approved") : t("pay.draft")}</Badge>}
        {run && <span className="text-[12px] text-muted">{fmtDateTime(approved ? run.approved_at : run.created_at, lang)}</span>}
        <div className="ms-auto flex flex-wrap gap-2">
          {run && <><Button onClick={() => void exp("xlsx")}><FileSpreadsheet />{t("a.exportExcel")}</Button><Button onClick={() => void exp("pdf")}><FileText />{t("a.exportPdf")}</Button></>}
          {writable && run && !approved && <Button variant="ghost" aria-label={t("a.delete")} title={t("a.delete")} onClick={async () => {
            if (await confirm({ title: t("a.delete"), text: fmtMonth(month, lang), danger: true, confirm: t("a.delete") })) { try { await call("payroll.delete", { month }); await reload(); } catch (e) { toast.error(errorText(t, e)); } }
          }}><Trash /></Button>}
          {writable && !approved && <Button variant={run && !data.changed ? "secondary" : "primary"} loading={busy === "payroll.generate"} onClick={() => void act("payroll.generate", t("pay.generated", { m: fmtMonth(month, lang) }))}><Calculator />{run ? t("pay.regenerate") : t("pay.generate")}</Button>}
          {writable && run && !approved && <Button variant="primary" disabled={data.changed > 0} loading={busy === "payroll.approve"} onClick={async () => {
            if (await confirm({ title: t("pay.approve"), text: t("pay.approveConfirm"), confirm: t("pay.approve") })) void act("payroll.approve", t("pay.approved"));
          }}><Lock />{t("pay.approve")}</Button>}
          {can("admin", "write") && approved && <Button loading={busy === "payroll.reopen"} onClick={() => void act("payroll.reopen")}><LockOpen />{t("pay.reopen")}</Button>}
        </div>
      </div>
      {loading && !data ? <SkeletonRows /> : error && !data ? <EmptyState title={errorText(t, error)} action={<Button onClick={() => void reload()}>{t("a.retry")}</Button>} /> : !run ? (
        <EmptyState title={t("pay.noRun")} text={t("pay.noRunText")} action={writable && <Button variant="primary" loading={!!busy} onClick={() => void act("payroll.generate", t("pay.generated", { m: fmtMonth(month, lang) }))}><Calculator />{t("pay.generate")}</Button>} />
      ) : (
        <>
          {data.changed > 0 && (
            <div role="status" className="mb-4 flex items-center gap-3 rounded-lg border border-warning/30 bg-warning-soft px-4 py-2.5 text-[13px] text-warning">
              <CircleAlert className="size-4 shrink-0" /><span>{t("pay.changed", { n: data.changed })}</span></div>
          )}
          <div className="u-stagger mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={tf("net")} value={<CountUp value={tot.net} />} tone="accent" hint={`${t("pay.employees")}: ${tot.employees} · ${t("pay.lines")}: ${tot.lines}`} />
            <Stat label={t("pay.morning")} icon={<Sun />} value={fmtNum(byShift.morning?.net ?? 0)} hint={`${t("pay.employees")}: ${byShift.morning?.n ?? 0}`} />
            <Stat label={t("pay.evening")} icon={<Moon />} tone="warning" value={fmtNum(byShift.evening?.net ?? 0)} hint={`${t("pay.employees")}: ${byShift.evening?.n ?? 0}`} />
            <Stat label={tf("deductions")} tone="danger" value={<span dir="ltr">{fmtNum(tot.deductions)}</span>} hint={`${tf("gross")}: ${fmtNum(tot.gross)}`} />
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Input value={qLive} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }} placeholder={t("a.search")} className="w-64" />
            <Segmented value={shift} onChange={setShift} options={[{ value: "", label: t("c.all") }, { value: "morning", label: t("pay.morning"), icon: <Sun /> }, { value: "evening", label: t("pay.evening"), icon: <Moon /> }]} />
            <span className="ms-auto text-[12.5px] text-muted">{t("c.records", { n: data.lines.length })}</span>
          </div>
          <Card className="overflow-hidden">
            <DataTable cols={cols} rows={data.lines} empty={<EmptyState small title={t("c.noResults")} />} maxHeight="max(320px, calc(100 * var(--vh) - 360px - var(--dock-h)))"
              onOpen={(r) => (writable ? setEditEmp(r.employee_id) : setOpen(r))}
              onMenu={(r, e) => { e.preventDefault(); openMenu(e, [
                ...(writable ? [{ label: t("sal.edit"), icon: Pencil, shortcut: "Enter", run: () => setEditEmp(r.employee_id) }] : []),
                { label: t("pay.breakdown"), icon: ListTree, run: () => setOpen(r) },
                { label: t("sal.openFile"), icon: IdCard, run: () => navigate("employees", r.employee_id) },
              ]); }} />
          </Card>
        </>
      )}
      <Breakdown line={open} month={month} onClose={() => setOpen(null)} />
      <SalaryEditor employeeId={editEmp} month={month} onClose={() => setEditEmp(null)} onSaved={async () => {
        setEditEmp(null);
        if (run && !approved) { try { await call("payroll.generate", { month }); toast.info(t("sal.recalculated")); } catch (e) { toast.error(errorText(t, e)); } await reload(); }
        else if (approved) toast.info(t("sal.approvedNote"));
      }} />
    </>
  );
}

function Breakdown({ line, month, onClose }: { line: any; month: string; onClose: () => void }) {
  const { t, tf, to, lang } = useI18n();
  if (!line) return null;
  const label = (d: any) => {
    const base = t(`pay.code.${d.code}` as Key);
    const extra = d.name ? ` — ${d.name}` : d.pct ? ` (${d.pct}%)` : d.days ? ` (${t("lv.days", { n: d.days })})` : d.minutes ? ` (${t("c.minutes", { n: d.minutes })})` : d.count ? ` (${d.count})` : "";
    return base + extra;
  };
  const group = (type: string) => line.detail.filter((d: any) => d.type === type);
  const Row = ({ k, v, strong, tone }: { k: string; v: unknown; strong?: boolean; tone?: string }) => (
    <div className={cn("flex justify-between py-1.5 text-[13px]", strong && "border-t border-border pt-2 font-semibold")}><span>{k}</span><span className={tone}>{money(v, strong)}</span></div>
  );
  return (
    <Dialog open onClose={onClose} width={520} title={`${t("pay.breakdown")} · ${line.employee_name}`}>
      <div className="mb-3 flex items-center gap-2 text-[12.5px] text-muted">
        <Badge tone={line.shift === "evening" ? "warning" : "neutral"}>{to(line.shift)}</Badge>{fmtMonth(month, lang)}
      </div>
      <Row k={tf("nominal")} v={line.nominal} />
      {group("allowance").map((d: any, i: number) => <Row key={"a" + i} k={label(d)} v={d.amount} />)}
      {group("reward").map((d: any, i: number) => <Row key={"r" + i} k={label(d)} v={d.amount} />)}
      <Row k={tf("gross")} v={line.gross} strong />
      {group("deduction").map((d: any, i: number) => <Row key={"d" + i} k={label(d)} v={-d.amount} tone="text-danger" />)}
      <Row k={tf("deductions")} v={line.deductions} strong tone="text-danger" />
      <div className="mt-3 flex items-baseline justify-between rounded-lg bg-accent-soft px-4 py-3 text-accent-strong">
        <span className="text-[13px] font-semibold">{tf("net")}</span><span className="text-[22px] font-bold">{money(line.net)}</span>
      </div>
    </Dialog>
  );
}

function Compare() {
  const { t, lang } = useI18n();
  const [b, setB] = useState(thisMonth());
  const [a, setA] = useState(shiftMonth(thisMonth(), -1));
  const { data, error, loading } = useAsync<any>(() => call("payroll.compare", { a, b }), [a, b]);
  const rows = (data?.rows ?? []).map((r: any) => ({ ...r, id: r.employee_id }));
  const cols: Col<any>[] = [
    { key: "employee_name", label: t("c.employee"), render: (r) => <EmployeeLink id={r.employee_id} name={r.employee_name} /> },
    { key: "a", label: fmtMonth(a, lang), align: "end", render: (r) => money(r.a) },
    { key: "b", label: fmtMonth(b, lang), align: "end", render: (r) => money(r.b) },
    { key: "diff", label: t("pay.diff"), align: "end", render: (r) => <span className={cn(r.diff > 0 ? "text-success" : r.diff < 0 ? "text-danger" : "text-muted")}>{r.diff > 0 ? "+" : ""}{money(r.diff, true)}</span> },
  ];
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="text-[13px] text-muted">{t("pay.monthA")}</span><MonthPicker value={a} onChange={(v) => v && setA(v)} />
        <span className="text-[13px] text-muted">{t("pay.monthB")}</span><MonthPicker value={b} onChange={(v) => v && setB(v)} />
      </div>
      {loading && !data ? <SkeletonRows /> : error ? <EmptyState title={t("pay.noRun")} text={errorText(t, error)} /> : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Stat label={fmtMonth(a, lang)} value={<span dir="ltr">{fmtNum(data.totalA)}</span>} />
            <Stat label={fmtMonth(b, lang)} value={<span dir="ltr">{fmtNum(data.totalB)}</span>} tone="accent" />
            <Stat label={t("pay.diff")} value={<span dir="ltr">{fmtNum(data.totalB - data.totalA)}</span>} tone={data.totalB >= data.totalA ? "success" : "danger"} />
          </div>
          <Card className="overflow-hidden"><DataTable cols={cols} rows={rows} onOpen={(r) => navigate("employees", r.employee_id)} /></Card>
        </>
      )}
    </>
  );
}

function Log() {
  const { t, tf, to, lang } = useI18n();
  const { data, loading } = useAsync<any[]>(() => call("payroll.log", {}), []);
  if (loading && !data) return <SkeletonRows />;
  if (!data?.length) return <EmptyState title={t("c.nothing")} />;
  return (
    <Card>
      <CardHeader title={t("pay.log")} />
      <ul className="divide-y divide-border">
        {data.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[13px]">
            <span className="w-36 shrink-0 text-[12px] text-muted">{fmtDateTime(r.ts, lang)}</span>
            <span className="w-56 shrink-0">{r.employee_name ? <EmployeeLink id={r.employee_id} name={r.employee_name} /> : "—"}</span>
            <span className="flex-1">{tf(r.field)}</span>
            <span className="tabular text-muted" dir="ltr">{logVal(r.field, r.old_value, to)} → <b className="text-fg">{logVal(r.field, r.new_value, to)}</b></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
