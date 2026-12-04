import { Award } from "lucide-react";
import { useMemo, useState } from "react";
import { EmployeeLink } from "../components/records/fields";
import { KindView } from "../components/records/KindView";
import { RecordForm } from "../components/records/RecordForm";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, PageHeader, Stat } from "../components/ui/card";
import { Segmented } from "../components/ui/controls";
import { Input } from "../components/ui/input";
import { EmptyState, SkeletonRows, Tabs } from "../components/ui/misc";
import { DataTable, type Col } from "../components/ui/table";
import { call } from "../lib/engine";
import { useI18n, type Key } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { daysBetween, debounce, fmtDate, today } from "../lib/utils";
import { idFrom } from "./_simple";

export default function Career({ route }: { route: string[] }) {
  const { t } = useI18n();
  const tab = (["due", "history", "transfers"] as const).find((x) => x === route[1]) ?? "due";
  return (
    <>
      <PageHeader title={t("car.title")} subtitle={t("car.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("career", v)} className="mb-5"
        tabs={[{ value: "due", label: t("car.due") }, { value: "history", label: t("car.history") }, { value: "transfers", label: t("car.transfers") }]} />
      {tab === "due" && <Due />}
      {tab === "history" && <KindView kind="promotions" openId={idFrom(route, 2)} dateRange />}
      {tab === "transfers" && <KindView kind="transfers" openId={idFrom(route, 2)} dateRange />}
    </>
  );
}

function Due() {
  const { t, to, tf, lang } = useI18n();
  const { schema, can } = useSession();
  const [within, setWithin] = useState<"60" | "180" | "365">("60");
  const [q, setQ] = useState("");
  const [qLive, setQLive] = useState("");
  const setQd = useMemo(() => debounce(setQ, 250), []);
  const { data, loading, reload } = useAsync<any[]>(() => call("career.due", { within_days: Number(within), q }), [within, q]);
  const [rec, setRec] = useState<any>(null);
  const rows = (data ?? []).map((r) => ({ ...r, id: `${r.employee_id}-${r.kind}` }));
  const now = today();
  const cols: Col<any>[] = [
    { key: "employee_name", label: t("c.employee"), render: (r) => <EmployeeLink id={r.employee_id} name={r.employee_name} /> },
    { key: "job_title", label: "job_title" },
    { key: "kind", label: t("c.type"), render: (r) => <Badge tone={r.kind === "promotion" ? "accent" : "neutral"}>{to(r.kind)}</Badge> },
    { key: "grade", label: "grade", render: (r) => <span className="tabular">{r.grade} / {r.stage}</span> },
    { key: "date", label: t("c.since"), render: (r) => <span className="tabular">{fmtDate(r.date, lang)}</span> },
    { key: "status", label: t("c.status"), render: (r) => {
      const d = daysBetween(now, r.date);
      return <Badge tone={r.status === "due" ? "danger" : "warning"} dot>{t(`car.status.${r.status}` as Key)}{d > 0 ? ` · ${t("car.within", { n: d })}` : ""}</Badge>;
    } },
    { key: "act", label: "", sortable: false, render: (r) => can("hr", "write") ? <Button size="sm" onClick={(e) => { e.stopPropagation(); setRec({ employee_id: r.employee_id, kind: r.kind, date: r.date }); }}><Award />{t("car.record")}</Button> : null },
  ];
  cols[1].label = tf("job_title");
  cols[3].label = `${tf("grade")} / ${tf("stage")}`;
  cols[4].label = t("car.due");
  const dueN = rows.filter((r) => r.status === "due").length;
  return (
    <>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label={t("car.status.due")} value={dueN} tone={dueN ? "danger" : "neutral"} />
        <Stat label={t("car.status.soon")} value={rows.length - dueN} tone="warning" />
        <Stat label={to("promotion")} value={rows.filter((r) => r.kind === "promotion").length} tone="accent" />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input value={qLive} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }} placeholder={t("a.search")} className="w-64" />
        <Segmented value={within} onChange={setWithin} options={[{ value: "60", label: t("car.within", { n: 60 }) }, { value: "180", label: t("car.within", { n: 180 }) }, { value: "365", label: t("car.within", { n: 365 }) }]} />
      </div>
      {loading && !data ? <SkeletonRows /> : !rows.length ? <EmptyState title={t("c.nothing")} /> : (
        <Card className="overflow-hidden"><DataTable cols={cols} rows={rows} onOpen={(r) => navigate("employees", r.employee_id)} /></Card>
      )}
      {schema.promotions && <RecordForm kind={schema.promotions} open={!!rec} initial={rec} onClose={() => setRec(null)} onSaved={() => { setRec(null); void reload(); }} />}
    </>
  );
}
