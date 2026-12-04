import { FileSignature } from "lucide-react";
import { useState } from "react";
import { RefPicker } from "../components/records/fields";
import { KindView } from "../components/records/KindView";
import { Button } from "../components/ui/button";
import { PageHeader } from "../components/ui/card";
import { Field } from "../components/ui/controls";
import { Dialog } from "../components/ui/dialog";
import { Select } from "../components/ui/select";
import { call } from "../lib/engine";
import { useI18n } from "../lib/i18n";
import { useJob } from "../lib/job";
import { useAsync } from "../lib/useAsync";
import { idFrom } from "./_simple";

export default function Documents({ route }: { route: string[] }) {
  const { t } = useI18n();
  const [tpl, setTpl] = useState(false);
  return (
    <>
      <PageHeader title={t("doc.title")} subtitle={t("doc.sub")} actions={<Button onClick={() => setTpl(true)}><FileSignature />{t("doc.fromTemplate")}</Button>} />
      <KindView kind="documents" openId={idFrom(route)} dateRange />
      <TemplateDialog open={tpl} onClose={() => setTpl(false)} />
    </>
  );
}

export function TemplateDialog({ open, onClose, employeeId }: { open: boolean; onClose: () => void; employeeId?: number }) {
  const { t } = useI18n();
  const job = useJob();
  const { data } = useAsync<any>(() => (open ? call("templates.list") : Promise.resolve(null)), [open]);
  const [id, setId] = useState<string | null>(null);
  const [emp, setEmp] = useState<number | null>(employeeId ?? null);
  const [text, setText] = useState("");
  const preview = async (tid: string | null, e: number | null) => {
    if (!tid) { setText(""); return; }
    setText(await call("templates.render", { id: Number(tid), employee_id: e }));
  };
  const name = data?.templates?.find((x: any) => String(x.id) === id)?.name ?? "letter";
  return (
    <Dialog open={open} onClose={onClose} title={t("doc.fromTemplate")} width={640}
      footer={<><Button onClick={onClose}>{t("a.close")}</Button>
        <Button variant="primary" disabled={!id} onClick={() => void job.exportFile({ method: "templates.pdf", params: { id: Number(id), employee_id: emp }, name, ext: "pdf" })}>{t("a.exportPdf")}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("doc.templates")}>
          <Select value={id} onChange={(v) => { setId(v); void preview(v, emp); }} options={(data?.templates ?? []).map((x: any) => ({ value: String(x.id), label: x.name }))} />
        </Field>
        <Field label={t("c.employee")}><RefPicker kind="employees" value={emp} onChange={(v) => { setEmp(v); void preview(id, v); }} /></Field>
      </div>
      {text && <div className="u-fade mt-5 whitespace-pre-wrap rounded-lg border border-border bg-canvas/40 p-6 text-[13.5px] leading-7">{text}</div>}
    </Dialog>
  );
}
