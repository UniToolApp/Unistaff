import type { ReactNode } from "react";
import { KindView, type KindViewProps } from "../components/records/KindView";
import { PageHeader } from "../components/ui/card";
import { useI18n, type Key } from "../lib/i18n";

export function SimplePage({ title, sub, route, actions, ...kv }: { title: Key; sub: Key; route: string[]; actions?: ReactNode } & KindViewProps) {
  const { t } = useI18n();
  const openId = route[1] && /^\d+$/.test(route[1]) ? Number(route[1]) : null;
  return (
    <>
      <PageHeader title={t(title)} subtitle={t(sub)} actions={actions} />
      <KindView openId={openId} dateRange {...kv} />
    </>
  );
}
export const idFrom = (route: string[], i = 1) => (route[i] && /^\d+$/.test(route[i]) ? Number(route[i]) : null);
