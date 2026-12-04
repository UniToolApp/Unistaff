import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { KindView } from "../components/records/KindView";
import { Badge } from "../components/ui/badge";
import { PageHeader } from "../components/ui/card";
import { Segmented } from "../components/ui/controls";
import { useToast } from "../components/ui/toast";
import { api } from "../lib/engine";
import { errorText, useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { fmtDate } from "../lib/utils";
import { idFrom } from "./_simple";

export default function Tasks({ route }: { route: string[] }) {
  const { t, to, lang } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const [show, setShow] = useState<"open" | "all" | "overdue">("open");
  const [key, setKey] = useState(0);
  return (
    <>
      <PageHeader title={t("tsk.title")} subtitle={t("tsk.sub")}
        actions={<Segmented value={show} onChange={setShow} options={[{ value: "open", label: to("open") }, { value: "overdue", label: t("tsk.overdue") }, { value: "all", label: t("c.all") }]} />} />
      <KindView kind="tasks" openId={idFrom(route)} reloadKey={`${show}${key}`}
        fixed={show === "open" ? { status: ["open", "in_progress"] } : undefined}
        rowClass={(r) => (show === "overdue" && !r.overdue ? "hidden" : r.overdue ? "[&_td:first-child]:shadow-[inset_3px_0_0_var(--danger)]" : undefined)}
        extraCols={[{ key: "overdue", label: t("tsk.overdue"), sortable: false, render: (r: any) => r.overdue ? <Badge tone="danger" dot>{fmtDate(r.due_date, lang)}</Badge> : null }]}
        extraMenu={(r) => can("hr", "write") && r.status !== "done" ? [{ label: to("done"), icon: CircleCheck, run: async () => {
          try { const full = await api.get("tasks", r.id); await api.save("tasks", { ...full, status: "done" }); setKey((k) => k + 1); toast.success(t("c.saved")); } catch (e) { toast.error(errorText(t, e)); }
        } }] : []} />
    </>
  );
}
