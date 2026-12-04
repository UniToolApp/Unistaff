import { useState } from "react";
import { KindView } from "../components/records/KindView";
import { Badge, toneOf } from "../components/ui/badge";
import { PageHeader } from "../components/ui/card";
import { Segmented } from "../components/ui/controls";
import { useI18n } from "../lib/i18n";
import { idFrom } from "./_simple";

export default function Assignments({ route }: { route: string[] }) {
  const { t, to } = useI18n();
  const [state, setState] = useState<"all" | "active" | "ended">("all");
  return (
    <>
      <PageHeader title={t("asg.title")} subtitle={t("asg.sub")}
        actions={<Segmented value={state} onChange={setState} options={[{ value: "all", label: t("c.all") }, { value: "active", label: t("asg.active") }, { value: "ended", label: t("asg.ended") }]} />} />
      <KindView kind="assignments" openId={idFrom(route)} dateRange reloadKey={state}
        extraCols={[{ key: "state", label: t("c.status"), sortable: false, render: (r: any) => <Badge tone={toneOf(r.state)} dot>{to(r.state)}</Badge> }]}
        rowClass={(r) => (state !== "all" && r.state !== state ? "hidden" : undefined)} />
    </>
  );
}
