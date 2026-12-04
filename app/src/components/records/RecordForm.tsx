import { FileImage, FileText, Paperclip, Plus, ScanLine, Trash, Upload, X } from "lucide-react";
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
import { Combo, FieldInput, resetSuggestions, useSuggestions } from "./fields";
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
  const [papers, setPapers] = useState<PaperDraft[]>([]);
  const editing = !!initial?.id;
  const writable = can(kind.group, "write");
  useEffect(() => {
    if (!open) return;
    setRec(initial?.id ? { ...initial } : defaults(kind, initial ?? {}));
    setErrors({});
    setQueued([]);
    setPapers([]);
    setApply(kind.name !== "transfers");
  }, [open, initial, kind]);
  const set = (k: string, v: any) => { setRec((r: any) => ({ ...r, [k]: v })); setErrors((e) => { const n = { ...e }; delete n[k]; return n; }); };
  useDropTarget(open && writable ? (files) => setQueued((q) => [...q, ...files]) : null);

  const save = useCallback(async (force = false) => {
    const unnamed = papers.findIndex((d) => !d.name.trim() && d.files.length);
    if (unnamed >= 0) { toast.error(t("pap.needName")); return; }
    setBusy(true);
    try {
      const payload: any = {};
      for (const f of kind.fields) if (visible(f, rec)) payload[f.key] = rec[f.key] ?? null;
      if (rec.id) payload.id = rec.id;
      const saved: any = await api.save(kind.name, payload, force, apply);
      if (queued.length) { await addFiles(kind.name, saved.id, queued); }
      for (const d of papers.filter((x) => x.name.trim())) {
        const doc: any = await api.save("personal_docs", { employee_id: saved.id, paper_type: d.name.trim() });
        if (d.files.length) await addFiles("personal_docs", doc.id, d.files);
      }
      if (kind.name === "employees" || kind.name === "personal_docs") resetSuggestions();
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
  }, [kind, rec, apply, queued, papers, toast, t, confirm, onSaved]);

  const fieldEl = (f: FieldDef) => visible(f, rec) && (
    <Field key={f.key} label={tf(f.key)} required={f.required} error={errors[f.key]}
      hint={f.key === "nominal_salary" ? t("emp.salaryHint") : f.key === "evening_salary" ? t("emp.eveningHint") : f.key === "shift" ? t("emp.shiftHint")
        : kind.name === "attendance" && f.key === "approved" ? t("att.approvedHint")
        : kind.name === "advances" && f.key === "months" ? t("adv.monthsHint") : kind.name === "advances" && f.key === "installment" ? t("adv.installmentHint")
        : kind.name === "advances" && f.key === "fine_type" ? t("adv.fineHint") : kind.name === "employees" && f.key === "grade" ? t("emp.gradeHint")
        : kind.name === "leaves" && f.key === "hours" ? t("lv.hourlyHint") : undefined}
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
      {kind.name === "employees" && writable && (
        <div className="mt-1"><PaperDrafts drafts={papers} setDrafts={setPapers} editing={editing} employeeName={rec.full_name ?? ""} /></div>
      )}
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

type PaperDraft = { key: number; name: string; files: Picked[] };
const QUICK_PAPERS = ["appointment_order", "start_order", "national_card", "residence_card", "degree_cert"];
let draftKey = 0;

/** Official papers added with the employee: each one scanned or attached as its own file and given a name.
 *  Names typed here are kept, so the next employee only picks them. */
function PaperDrafts({ drafts, setDrafts, editing, employeeName }: { drafts: PaperDraft[]; setDrafts: (f: (d: PaperDraft[]) => PaperDraft[]) => void; editing: boolean; employeeName: string }) {
  const { t, to } = useI18n();
  const lists = useSuggestions();
  const [scanFor, setScanFor] = useState<number | null>(null);
  const saved = lists.paper_type ?? [];
  const add = (name = "") => setDrafts((d) => [...d, { key: ++draftKey, name, files: [] }]);
  const patch = (key: number, p: Partial<PaperDraft>) => setDrafts((d) => d.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const used = new Set(drafts.map((d) => d.name));
  const quick = [...QUICK_PAPERS, ...saved].filter((n) => !used.has(n)).slice(0, 14);
  const current = drafts.find((d) => d.key === scanFor);
  return (
    <section className="mb-5">
      <h4 className="mb-1.5 border-b border-border pb-1.5 text-[12px] font-semibold text-muted">{t(editing ? "pap.formAddMore" : "pap.formTitle")}</h4>
      <p className="mb-3 text-[12px] text-muted">{t("pap.formHint")}</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {quick.map((n) => (
          <button key={n} type="button" onClick={() => add(n)}
            className="u-press inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-border-strong px-2.5 text-[12px] text-muted hover:border-accent hover:text-accent">
            <Plus className="size-3" />{QUICK_PAPERS.includes(n) ? to(n) : n}
          </button>
        ))}
        <button type="button" onClick={() => add()} className="u-press inline-flex h-7 items-center gap-1 rounded-full bg-accent-soft px-3 text-[12px] font-medium text-accent-strong">
          <Plus className="size-3" />{t("pap.newNamed")}
        </button>
      </div>
      {drafts.length > 0 && (
        <div className="space-y-2">
          {drafts.map((d) => (
            <div key={d.key} className="u-fade flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2/50 p-2">
              <div className="w-60 min-w-0"><Combo value={d.name} onChange={(v) => patch(d.key, { name: v })} suggestions={saved} builtIn={QUICK_PAPERS} placeholder={t("pap.namePh")} /></div>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {d.files.map((f, i) => (
                  <span key={i} className="inline-flex max-w-[220px] items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[12px]">
                    <FileText className="size-3.5 shrink-0 text-danger" /><span className="truncate" dir="auto">{f.name}</span>
                    <button type="button" aria-label={t("a.remove")} className="text-muted hover:text-danger" onClick={() => patch(d.key, { files: d.files.filter((_, j) => j !== i) })}><X className="size-3" /></button>
                  </span>
                ))}
                {!d.files.length && <span className="text-[12px] text-muted">{t("pap.noFileYet")}</span>}
              </div>
              <Button size="sm" variant="ghost" type="button" onClick={() => setScanFor(d.key)}><ScanLine />{t("scan.button")}</Button>
              <Button size="sm" variant="ghost" type="button" onClick={async () => {
                const f = await pickFiles({ extensions: ["pdf", "png", "jpg", "jpeg", "webp", "tif", "tiff", "bmp"] });
                if (f.length) patch(d.key, { files: [...d.files, ...f] });
              }}><Upload />{t("a.attach")}</Button>
              <Button size="icon" variant="ghost" type="button" className="size-8" aria-label={t("a.remove")} onClick={() => setDrafts((x) => x.filter((y) => y.key !== d.key))}><Trash /></Button>
            </div>
          ))}
        </div>
      )}
      <ScanDialog open={scanFor !== null} onClose={() => setScanFor(null)}
        name={current ? `${QUICK_PAPERS.includes(current.name) ? to(current.name) : current.name}${employeeName ? " - " + employeeName : ""}` : ""}
        onDone={(f) => { if (current) patch(current.key, { files: [...current.files, f] }); }} />
    </section>
  );
}
