import { useState } from "react";
import { KindView } from "../components/records/KindView";
import { PageHeader } from "../components/ui/card";
import { Segmented } from "../components/ui/controls";
import { useI18n } from "../lib/i18n";
import { idFrom } from "./_simple";

const GOOD = ["thanks", "appreciation", "praise"];
const BAD = ["notice", "warning", "penalty", "investigation"];

export default function Recognition({ route }: { route: string[] }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<"all" | "good" | "bad">("all");
  return (
    <>
      <PageHeader title={t("rec.title")} subtitle={t("rec.sub")}
        actions={<Segmented value={tab} onChange={setTab} options={[{ value: "all", label: t("c.all") }, { value: "good", label: t("rec.good") }, { value: "bad", label: t("rec.bad") }]} />} />
      <KindView kind="recognition" openId={idFrom(route)} dateRange fixed={tab === "good" ? { kind: GOOD } : tab === "bad" ? { kind: BAD } : undefined}
        newDefaults={tab === "bad" ? { kind: "notice" } : undefined} />
    </>
  );
}
