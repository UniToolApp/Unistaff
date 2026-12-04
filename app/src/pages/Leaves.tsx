import { CircleCheck, CircleX, LogIn } from "lucide-react";
import { useMemo, useState } from "react";
import { EmployeeLink } from "../components/records/fields";
import { KindView } from "../components/records/KindView";
import { Badge } from "../components/ui/badge";
import { Card, PageHeader } from "../components/ui/card";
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
import { cn, debounce } from "../lib/utils";
import { idFrom } from "./_simple";

export default function Leaves({ route }: { route: string[] }) {
  const { t } = useI18n();
  const tab = route[1] === "balances" ? "balances" : "requests";
  return (
    <>
      <PageHeader title={t("lv.title")} subtitle={t("lv.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("leaves", v === "balances" ? "balances" : "")} className="mb-5"
        tabs={[{ value: "requests", label: t("lv.requests") }, { value: "balances", label: t("lv.balances") }]} />
      {tab === "requests" ? <Requests route={route} /> : <Balances />}
    </>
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
