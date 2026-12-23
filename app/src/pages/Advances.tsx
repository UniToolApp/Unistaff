import { HandCoins } from "lucide-react";
import { useState } from "react";
import { KindView } from "../components/records/KindView";
import { RecordForm } from "../components/records/RecordForm";
import { Badge } from "../components/ui/badge";
import { PageHeader } from "../components/ui/card";
import { Tabs } from "../components/ui/misc";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { fmtMonth, fmtNum, thisMonth, today } from "../lib/utils";
import { idFrom } from "./_simple";

export default function Advances({ route }: { route: string[] }) {
  const { t, tf, lang } = useI18n();
  const { schema, can } = useSession();
  const tab = route[1] === "assets" ? "assets" : route[1] === "payments" ? "payments" : "advances";
  const [pay, setPay] = useState<any>(null);
  const [key, setKey] = useState(0);
  return (
    <>
      <PageHeader title={t("adv.title")} subtitle={t("adv.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("advances", v === "advances" ? "" : v)} className="mb-5"
        tabs={[{ value: "advances", label: t("adv.advances") }, { value: "payments", label: t("adv.payments") }, { value: "assets", label: t("adv.assets") }]} />
      {tab === "advances" && (
        <KindView kind="advances" openId={idFrom(route)} reloadKey={key} dateRange
          extraCols={[
            { key: "end_month", label: tf("end_month"), sortable: false, render: (r: any) => r.end_month ? <span>{fmtMonth(r.end_month, lang)}</span> : <span className="text-muted/60">—</span> },
            { key: "overdue", label: tf("overdue"), align: "end", sortable: false, render: (r: any) => r.overdue > 0
              ? <Badge tone="danger" dot>{fmtNum(r.overdue)}{r.fine_type && r.fine_type !== "none" ? ` · ${t("adv.fineOn")}` : ""}</Badge> : <span className="text-muted/60">—</span> },
            { key: "paid", label: tf("paid"), align: "end", sortable: false, render: (r: any) => <span className="tabular" dir="ltr">{fmtNum(r.paid)}</span> },
            { key: "remaining", label: tf("remaining"), align: "end", sortable: false, render: (r: any) => r.remaining > 0
              ? <span className="tabular font-semibold" dir="ltr">{fmtNum(r.remaining)}</span> : <Badge tone="success" dot>{t("a.done")}</Badge> },
          ]}
          extraMenu={(r) => can("finance", "write") && r.remaining > 0 ? [{ label: t("adv.pay"), icon: HandCoins, run: () =>
            setPay({ advance_id: r.id, employee_id: r.employee_id, amount: Math.min(r.installment, r.remaining), date: today(), month: thisMonth() }) }] : []} />
      )}
      {tab === "payments" && <KindView kind="advance_payments" openId={idFrom(route, 2)} dateRange noCreate reloadKey={key} />}
      {tab === "assets" && <KindView kind="assets" openId={idFrom(route, 2)} dateRange />}
      {schema.advance_payments && <RecordForm kind={schema.advance_payments} open={!!pay} initial={pay} title={t("adv.pay")}
        onClose={() => setPay(null)} onSaved={() => { setPay(null); setKey((k) => k + 1); }} />}
    </>
  );
}
