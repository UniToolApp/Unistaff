import { CalendarClock, Check, MoreHorizontal, Pencil, Plus, Trash } from "lucide-react";
import { useState } from "react";
import { api } from "../../lib/engine";
import { errorText, useI18n } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { useAsync } from "../../lib/useAsync";
import { cn, fmtDate } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { useConfirm } from "../ui/dialog";
import { useMenu } from "../ui/menu";
import { EmptyState, SkeletonRows } from "../ui/misc";
import { useToast } from "../ui/toast";
import { useSuggestions } from "./fields";
import { Attachments, RecordForm } from "./RecordForm";

/** The papers most files are expected to hold; shown as a checklist. */
const ESSENTIAL = ["appointment_order", "start_order", "national_card", "residence_card", "degree_cert"];

/** Official papers of one employee (appointment order, national ID card…), each with its scanned or attached files. */
export function Papers({ employeeId, employeeName, onChanged }: { employeeId: number; employeeName: string; onChanged?: () => void }) {
  const { t, to, lang } = useI18n();
  const { schema, can } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const openMenu = useMenu();
  const writable = can("hr", "write");
  const lists = useSuggestions();
  const { data, loading, reload } = useAsync(() => api.list("personal_docs", { employee_id: employeeId, sort: "paper_type", desc: false, limit: 200 }), [employeeId]);
  const [form, setForm] = useState<any>(null);
  const rows = data?.rows ?? [];
  const have = new Set(rows.map((r: any) => r.paper_type));
  const today = new Date().toISOString().slice(0, 10);
  const del = async (r: any) => {
    if (!(await confirm({ title: t("a.delete"), text: to(r.paper_type), danger: true, confirm: t("a.delete") }))) return;
    try { await api.del("personal_docs", [r.id]); reload(); onChanged?.(); } catch (e) { toast.error(errorText(t, e)); }
  };
  if (loading && !data) return <SkeletonRows rows={4} />;
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-2 p-3.5">
        <span className="me-1 text-[12.5px] text-muted">{t("pap.checklist")}</span>
        {[...ESSENTIAL, ...(lists.paper_type ?? [])].map((k) => (
          <button key={k} disabled={have.has(k) || !writable} onClick={() => setForm({ employee_id: employeeId, paper_type: k })}
            className={cn("u-press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px]",
              have.has(k) ? "border-transparent bg-success-soft text-success" : "border-dashed border-border-strong text-muted hover:border-accent hover:text-accent")}>
            {have.has(k) ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}{to(k)}
          </button>
        ))}
        <span className="flex-1" />
        {writable && <Button variant="primary" onClick={() => setForm({ employee_id: employeeId })}><Plus />{t("pap.new")}</Button>}
      </Card>
      {!rows.length ? (
        <EmptyState title={t("pap.empty")} text={t("pap.emptyText")}
          action={writable && <Button variant="subtle" onClick={() => setForm({ employee_id: employeeId })}><Plus />{t("pap.new")}</Button>} />
      ) : (
        <div className="u-stagger grid gap-4 lg:grid-cols-2">
          {rows.map((r: any) => {
            const expired = r.expiry_date && r.expiry_date < today;
            return (
              <Card key={r.id} className="flex flex-col">
                <div className="flex items-start gap-3 border-b border-border px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-[14.5px] font-semibold">{to(r.paper_type)}</h3>
                      {r.paper_no && <span className="tabular text-[12.5px] text-muted" dir="ltr">#{r.paper_no}</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                      {r.issuer && <span>{r.issuer}</span>}
                      {r.issue_date && <span>{t("pap.issued")} {fmtDate(r.issue_date, lang)}</span>}
                      {r.expiry_date && (expired
                        ? <Badge tone="danger"><CalendarClock className="size-3" />{t("pap.expired")} {fmtDate(r.expiry_date, lang)}</Badge>
                        : <span>{t("pap.expires")} {fmtDate(r.expiry_date, lang)}</span>)}
                    </div>
                  </div>
                  {writable && (
                    <Button size="icon" variant="ghost" className="size-8" aria-label={t("a.more")} onClick={(e) => openMenu(e, [
                      { label: t("a.edit"), icon: Pencil, run: () => setForm(r) },
                      "sep", { label: t("a.delete"), icon: Trash, danger: true, run: () => void del(r) },
                    ])}><MoreHorizontal /></Button>
                  )}
                </div>
                <div className="flex-1 px-5 py-3">
                  <Attachments entity="personal_docs" entityId={r.id} writable={writable} compact bare scanName={`${to(r.paper_type)} - ${employeeName}`} />
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {schema.personal_docs && <RecordForm kind={schema.personal_docs} open={!!form} initial={form}
        onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); onChanged?.(); }} />}
    </div>
  );
}
