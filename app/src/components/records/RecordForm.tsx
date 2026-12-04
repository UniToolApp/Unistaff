import { FileImage, FileText, Paperclip, ScanLine, Trash, Upload } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, call } from "../../lib/engine";
import { addFiles, openAttachment, pickFiles, type Picked } from "../../lib/files";
import { useDropTarget } from "../../lib/drop";
import { errorText, useI18n, type Key } from "../../lib/i18n";
import { useSession, type FieldDef, type KindDef } from "../../lib/session";
import { cn, fmtBytes } from "../../lib/utils";
import { Button } from "../ui/button";
import { Field, Switch } from "../ui/controls";
import { useConfirm } from "../ui/dialog";
import { Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";
import { FieldInput, resetSuggestions, useSuggestions } from "./fields";
import { ScanDialog } from "./ScanDialog";

export const NEW_KEYS: Partial<Record<string, Key>> = {
  employees: "emp.new", documents: "doc.new", assignments: "asg.new", leaves: "lv.new", attendance: "att.new", recognition: "rec.new",
  promotions: "car.newPromo", transfers: "car.newTransfer", training: "trn.new", tasks: "tsk.new", payroll_items: "pay.newItem",
  advances: "adv.newAdvance", assets: "adv.newAsset",
};

const EMP_SECTIONS: { title: Key; keys: string[] }[] = [
  { title: "emp.sec.personal", keys: ["full_name", "emp_no", "mother_name", "gender", "birth_date", "birth_place", "national_id", "marital_status", "children_count", "phone", "email", "address"] },
  { title: "emp.sec.degree", keys: ["degree", "specialization", "university", "graduation_year"] },
  { title: "emp.sec.job", keys: ["job_title", "grade", "stage", "hire_date", "start_date", "department", "division", "unit", "employment_type", "status", "fingerprint_id"] },
  { title: "emp.sec.salary", keys: ["shift", "nominal_salary", "evening_salary"] },
  { title: "emp.sec.dates", keys: ["last_bonus_date", "last_promotion_date", "contract_end", "retirement_date", "notes"] },
];

export function visible(f: FieldDef, rec: any) {
  if (!f.showIf) return true;
  const v = rec[f.showIf.field];
  const s = typeof v === "boolean" ? (v ? "1" : "0") : v === null || v === undefined ? "" : String(v);
  return f.showIf.values.includes(s) || (s === "" && f.showIf.values.includes("0"));
}

function defaults(kind: KindDef, extra: any) {
  const r: any = {};
  for (const f of kind.fields) if (f.default !== undefined && f.default !== null) r[f.key] = f.default;
  return { ...r, ...extra };
}

export function RecordForm({ kind, open, initial, onClose, onSaved, title }: {
  kind: KindDef; open: boolean; initial: any | null; onClose: () => void; onSaved: (r: any) => void; title?: ReactNode;
}) {
  const { t, tf, tk } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const suggestions = useSuggestions();
  const [rec, setRec] = useState<any>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState<Picked[]>([]);
  const [apply, setApply] = useState(true);
  const editing = !!initial?.id;
  const writable = can(kind.group, "write");
  useEffect(() => {
    if (!open) return;
    setRec(initial?.id ? { ...initial } : defaults(kind, initial ?? {}));
    setErrors({});
    setQueued([]);
    setApply(kind.name !== "transfers");
  }, [open, initial, kind]);
  const set = (k: string, v: any) => { setRec((r: any) => ({ ...r, [k]: v })); setErrors((e) => { const n = { ...e }; delete n[k]; return n; }); };
  useDropTarget(open && writable ? (files) => setQueued((q) => [...q, ...files]) : null);

  const save = useCallback(async (force = false) => {
    setBusy(true);
    try {
      const payload: any = {};
      for (const f of kind.fields) if (visible(f, rec)) payload[f.key] = rec[f.key] ?? null;
      if (rec.id) payload.id = rec.id;
      const saved: any = await api.save(kind.name, payload, force, apply);
      if (queued.length) { await addFiles(kind.name, saved.id, queued); }
      if (kind.name === "employees") resetSuggestions();
      for (const w of saved.warnings ?? []) if (w.code === "over_balance") toast.info(t("lv.overBalance", { r: w.remaining, d: w.days - w.remaining }));
      toast.success(t("c.saved"));
      onSaved(saved);
    } catch (e: any) {
      const field = e?.data?.field;
      if (e?.code === "confirm_duplicate" || e?.code === "over_balance") {
        const text = e.code === "over_balance" ? t("lv.overBalance", { r: e.data.remaining, d: e.data.days - e.data.remaining }) : errorText(t, e);
        setBusy(false);
        if (await confirm({ title: t(e.code === "over_balance" ? "err.over_balance" : "err.duplicate"), text, confirm: t("a.saveAnyway") })) return save(true);
        return;
      }
      if (field) setErrors({ [field]: e.code === "overlap" ? t("lv.overlap") : errorText(t, e) });
      else toast.error(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }, [kind, rec, apply, queued, toast, t, confirm, onSaved]);

  const fieldEl = (f: FieldDef) => visible(f, rec) && (
    <Field key={f.key} label={tf(f.key)} required={f.required} error={errors[f.key]}
      hint={f.key === "nominal_salary" ? t("emp.salaryHint") : f.key === "evening_salary" ? t("emp.eveningHint") : f.key === "shift" ? t("emp.shiftHint")
        : kind.name === "attendance" && f.key === "approved" ? t("att.approvedHint") : undefined}
      className={cn(f.wide || f.type === "longtext" ? "sm:col-span-2" : "")}>
      <FieldInput f={f} value={rec[f.key]} invalid={!!errors[f.key]} onChange={(v) => set(f.key, v)} suggestions={suggestions} />
    </Field>
  );

  const fields = kind.fields.filter((f) => f.key !== "advance_id");
  return (
    <Dialog open={open} onClose={onClose} width={kind.name === "employees" ? 820 : 640}
      title={title ?? (editing ? `${t("a.edit")} · ${tk(kind.name)}` : t(NEW_KEYS[kind.name] ?? "a.new"))}
      footer={<>
        <Button onClick={onClose}>{t("a.cancel")}</Button>
        {writable && <Button variant="primary" loading={busy} onClick={() => save()}>{t("a.save")}</Button>}
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save(); }}>
        <fieldset disabled={!writable} className="contents">
          {kind.name === "employees" ? (
            EMP_SECTIONS.map((s) => (
              <section key={s.title} className="mb-5">
                <h4 className="mb-3 border-b border-border pb-1.5 text-[12px] font-semibold text-muted">{t(s.title)}</h4>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{s.keys.map((k) => fields.find((f) => f.key === k)).filter(Boolean).map((f) => fieldEl(f!))}</div>
              </section>
            ))
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">{fields.map(fieldEl)}</div>
          )}
          {!editing && (kind.name === "promotions" || kind.name === "transfers") && (
            <div className="mt-5 rounded-lg border border-border bg-surface-2/60 p-3">
              <Switch checked={apply} onChange={setApply} label={t(kind.name === "promotions" ? "car.apply" : "car.applyTransfer")} />
            </div>
          )}
        </fieldset>
        <button type="submit" hidden />
      </form>
      <div className="mt-6">
        <Attachments entity={kind.name} entityId={rec.id ?? null} queued={queued} setQueued={setQueued} writable={writable} />
      </div>
    </Dialog>
  );
}

export function Attachments({ entity, entityId, queued, setQueued, writable, compact, scanName, bare }: {
  entity: string; entityId: number | null; queued?: Picked[]; setQueued?: (f: Picked[]) => void; writable: boolean; compact?: boolean; scanName?: string; bare?: boolean;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [files, setFiles] = useState<any[]>([]);
  const [scan, setScan] = useState(false);
  const load = useCallback(() => { if (entityId) call<any[]>("files.list", { entity, entity_id: entityId }).then(setFiles).catch(() => undefined); else setFiles([]); }, [entity, entityId]);
  useEffect(load, [load]);
  const add = async (picked: Picked[]) => {
    if (!picked.length) return;
    if (!entityId) { setQueued?.([...(queued ?? []), ...picked]); return; }
    try { await addFiles(entity, entityId, picked); load(); toast.success(t("c.saved")); } catch (e) { toast.error(errorText(t, e)); }
  };
  const remove = async (id: number) => {
    try { await call("files.remove", { id }); load(); } catch (e) { toast.error(errorText(t, e)); }
  };
  const all = [...files.map((f) => ({ ...f, saved: true })), ...(queued ?? []).map((q, i) => ({ id: -1 - i, file_name: q.name, size: 0, saved: false }))];
  return (
    <div>
      <div className="mb-2 flex items-center gap-1">
        {!bare && <><Paperclip className="me-1 size-4 text-muted" /><span className="flex-1 text-[13px] font-semibold">{t("c.files")}</span></>}
        {bare && <span className="flex-1" />}
        {writable && <Button size="sm" variant="ghost" onClick={() => setScan(true)}><ScanLine />{t("scan.button")}</Button>}
        {writable && <Button size="sm" variant="ghost" onClick={async () => add(await pickFiles({ extensions: ["pdf", "png", "jpg", "jpeg", "webp", "tif", "tiff", "bmp", "doc", "docx", "xls", "xlsx"] }))}><Upload />{t("a.attach")}</Button>}
      </div>
      {all.length === 0 ? (
        <div className={cn("rounded-lg border border-dashed border-border-strong/70 text-center text-[12.5px] text-muted", compact ? "py-3" : "py-5")}>
          {writable ? t("c.dropFiles") : t("c.noFiles")}
        </div>
      ) : (
        <div className="u-stagger grid gap-2 sm:grid-cols-2">
          {all.map((f) => {
            const img = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(f.file_name);
            return (
              <div key={f.id} className="group flex items-center gap-2.5 rounded-lg border border-border bg-surface px-3 py-2">
                {img ? <FileImage className="size-5 shrink-0 text-accent" /> : <FileText className="size-5 shrink-0 text-danger" />}
                <button className="min-w-0 flex-1 text-start" disabled={!f.saved} onClick={() => void openAttachment(f.id)}>
                  <span className="block truncate text-[13px] hover:text-accent" dir="auto">{f.file_name}</span>
                  {f.saved && <span className="text-[11px] text-muted" dir="ltr">{fmtBytes(f.size)}</span>}
                </button>
                {writable && (
                  <button aria-label={t("a.remove")} title={t("a.remove")} className="text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                    onClick={() => f.saved ? void remove(f.id) : setQueued?.((queued ?? []).filter((_, i) => -1 - i !== f.id))}><Trash className="size-4" /></button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {writable && <ScanDialog open={scan} onClose={() => setScan(false)} name={scanName} onDone={(f) => add([f])} />}
    </div>
  );
}
