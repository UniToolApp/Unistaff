import { useState } from "react";
import { KindView } from "../components/records/KindView";
import { Badge, toneOf } from "../components/ui/badge";
import { PageHeader } from "../components/ui/card";
import { Tabs } from "../components/ui/misc";
import { useI18n } from "../lib/i18n";
import { idFrom } from "./_simple";

export default function Files({ route }: { route: string[] }) {
  const { t, to } = useI18n();
  const [tab, setTab] = useState<"evaluations" | "contracts" | "retirements">((["evaluations", "contracts", "retirements"].includes(route[1]) ? route[1] : "evaluations") as any);
  return (
    <>
      <PageHeader title={t("fil.title")} subtitle={t("fil.sub")} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "evaluations", label: t("fil.evaluations") }, { value: "contracts", label: t("fil.contracts") }, { value: "retirements", label: t("fil.retirements") }]} />
      <div key={tab} className="u-fade">
        <KindView kind={tab} openId={idFrom(route, 2) ?? idFrom(route)}
          extraCols={tab === "contracts" ? [{ key: "state", label: t("c.status"), sortable: false, render: (r: any) => <Badge tone={toneOf(r.state)} dot>{to(r.state)}</Badge> }] : undefined} />
      </div>
    </>
  );
}
