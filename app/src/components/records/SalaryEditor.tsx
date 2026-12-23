import { Moon, Plus, Sun, Trash } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, call } from "../../lib/engine";
import { errorText, useI18n } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { cn, fmtNum, thisMonth } from "../../lib/utils";
import { Button } from "../ui/button";
import { Field, Segmented, Switch } from "../ui/controls";
import { Dialog, useConfirm } from "../ui/dialog";
import { Input } from "../ui/input";
import { SkeletonRows } from "../ui/misc";
import { Select } from "../ui/select";
import { useToast } from "../ui/toast";

type Item = { id?: number; key: string; item_type: string; name: string; amount: number | null; percent: number | null; recurring: boolean; month?: string | null; shift: string; doc_id?: number | null; notes?: string | null };
const EMP_KEYS = ["nominal_salary", "evening_salary", "grade", "stage", "shift", "marital_status", "children_count"] as const;

/** Edit one employee's salary, allowances and deductions in place, with a live preview of the month's net. */
export function SalaryEditor({ employeeId, month = thisMonth(), onClose, onSaved }: { employeeId: number | null; month?: string; onClose: () => void; onSaved: () => void }) {
  const { t, tf, to } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useSession();
  const [emp, setEmp] = useState<any>(null);
  const [rules, setRules] = useState<any>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [removed, setRemoved] = useState<number[]>([]);
  const [preview, setPreview] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  const orig = useRef<{ emp: any; items: string }>({ emp: null, items: "" });

  useEffect(() => {
    if (!employeeId) return;
    setEmp(null); setItems([]); setRemoved([]); setPreview(null);
    void Promise.all([api.get("employees", employeeId), api.list("payroll_items", { employee_id: employeeId, limit: 200 }), call("rules.get")]).then(([e, it, r]: any[]) => {
      const rows: Item[] = it.rows.map((x: any) => ({ id: x.id, key: String(x.id), item_type: x.item_type, name: x.name, amount: x.amount, percent: x.percent, recurring: !!x.recurring, month: x.month, shift: x.shift || "morning", doc_id: x.doc_id, notes: x.notes }));
      orig.current = { emp: e, items: JSON.stringify(rows) };
      setEmp(e); setItems(rows); setRules(r);
    }).catch((er) => { toast.error(errorText(t, er)); onClose(); });
  }, [employeeId]); // eslint-disable-line

  const eveningOk = emp && (emp.degree === "bachelor" || rules?.payroll?.eveningAnyDegree);
  const patch = useMemo(() => (emp ? Object.fromEntries(EMP_KEYS.map((k) => [k, emp[k]])) : null), [emp]);
  useEffect(() => {
    if (!employeeId || !patch || !can("finance", "read")) return;
    const h = setTimeout(() => {
      void call<any[]>("payroll.preview", { employee_id: employeeId, month, patch, items: items.map((i) => ({ ...i, month: i.month || month })) }).then(setPreview).catch(() => setPreview(null));
    }, 220);
    return () => clearTimeout(h);
  }, [patch, items, employeeId, month]); // eslint-disable-line

  const set = (k: string, v: unknown) => setEmp((e: any) => ({ ...e, [k]: v }));
  const upd = (i: number, p: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const dirty = emp && (EMP_KEYS.some((k) => (emp[k] ?? null) !== (orig.current.emp?.[k] ?? null)) || JSON.stringify(items) !== orig.current.items || removed.length > 0);

  const save = async () => {
    const unnamed = items.find((i) => !i.name.trim() && (i.amount || i.percent));
    if (unnamed) { toast.error(t("sal.needName")); return; }
    setBusy(true);
    try {
      if (EMP_KEYS.some((k) => (emp[k] ?? null) !== (orig.current.emp?.[k] ?? null))) await api.save("employees", emp, true);
      const before = JSON.parse(orig.current.items || "[]") as Item[];
      for (const it of items) {
        if (!it.name.trim()) continue;
        const was = before.find((b) => b.id === it.id);
        if (was && JSON.stringify(was) === JSON.stringify(it)) continue;
        const saved: any = await api.save("payroll_items", { id: it.id, employee_id: employeeId, item_type: it.item_type, name: it.name, amount: it.amount, percent: it.percent,
          recurring: it.recurring, month: it.recurring ? null : it.month || month, shift: it.shift, doc_id: it.doc_id ?? null, notes: it.notes ?? null });
        // if a later line fails, saving again must not add this one twice
        setItems((xs) => xs.map((x) => (x.key === it.key ? { ...x, id: saved.id } : x)));
      }
      if (removed.length) { await api.del("payroll_items", removed); setRemoved([]); }
      toast.success(t("c.saved"));
      onSaved();
    } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };

  const close = async () => {
    if (busy) return;
    if (dirty && !(await confirm({ title: t("c.discardTitle"), text: t("c.discardText"), confirm: t("c.discard"), cancel: t("c.keepEditing"), danger: true }))) return;
    onClose();
  };
  const num = (k: string, w = "w-full") => (
    <Input type="number" min={0} dir="ltr" className={w} value={emp?.[k] ?? ""} onChange={(e) => set(k, e.target.value === "" ? null : Number(e.target.value))} />
  );
  const net = preview?.reduce((s, l) => s + Number(l.net || 0), 0) ?? null;

  return (
    <Dialog open={!!employeeId} onClose={() => void close()} width={760} title={emp ? `${t("sal.title")} · ${emp.full_name}` : t("sal.title")}
      footer={<>
        <span className="me-auto text-[12px] text-muted">{t("sal.hint")}</span>
        <Button onClick={() => void close()}>{t("a.cancel")}</Button>
        <Button variant="primary" loading={busy} disabled={!dirty} onClick={() => void save()}>{t("a.save")}</Button>
      </>}>
      {!emp ? <SkeletonRows rows={5} /> : (
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_230px]">
          <div className="min-w-0 space-y-5">
            <section>
              <h3 className="mb-3 text-[13px] font-semibold text-muted">{t("sal.basic")}</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label={tf("nominal_salary")} className="col-span-2">{num("nominal_salary")}</Field>
                <Field label={tf("grade")}>{num("grade")}</Field>
                <Field label={tf("stage")}>{num("stage")}</Field>
                <Field label={tf("marital_status")} className="col-span-2">
                  <Select value={emp.marital_status} onChange={(v) => set("marital_status", v)} options={["single", "married", "divorced", "widowed"].map((v) => ({ value: v, label: to(v) }))} />
                </Field>
                <Field label={tf("children_count")} className="col-span-2">{num("children_count")}</Field>
              </div>
            </section>
            {eveningOk && (
              <section>
                <h3 className="mb-3 text-[13px] font-semibold text-muted">{tf("shift")}</h3>
                <div className="flex flex-wrap items-end gap-3">
                  <Segmented value={emp.shift || "morning"} onChange={(v) => set("shift", v)}
                    options={[{ value: "morning", label: to("morning"), icon: <Sun /> }, { value: "evening", label: to("evening"), icon: <Moon /> }, { value: "both", label: to("both") }]} />
                  {(emp.shift === "evening" || emp.shift === "both") && <Field label={tf("evening_salary")} className="w-44">{num("evening_salary")}</Field>}
                </div>
              </section>
            )}
            <section>
              <div className="mb-2 flex items-center">
                <h3 className="flex-1 text-[13px] font-semibold text-muted">{t("sal.items")}</h3>
                <Button size="sm" variant="ghost" onClick={() => setItems((xs) => [...xs, { key: Math.random().toString(36).slice(2), item_type: "allowance", name: "", amount: null, percent: null, recurring: true, shift: "morning" }])}>
                  <Plus />{t("sal.addItem")}
                </Button>
              </div>
              {!items.length ? <div className="rounded-lg border border-dashed border-border py-5 text-center text-[12.5px] text-muted">{t("sal.noItems")}</div> : (
                <ul className="space-y-2">
                  {items.map((it, i) => (
                    <li key={it.key} className="grid grid-cols-[110px_minmax(0,1fr)_110px_70px_auto] items-center gap-2 rounded-lg bg-surface-2/60 p-2">
                      <Select size="sm" value={it.item_type} onChange={(v) => upd(i, { item_type: v ?? "allowance" })} options={["allowance", "reward", "deduction", "salary_cut"].map((v) => ({ value: v, label: to(v) }))} />
                      <Input className="h-8" placeholder={tf("name")} value={it.name} onChange={(e) => upd(i, { name: e.target.value })} />
                      <Input className="h-8" type="number" min={0} dir="ltr" placeholder={tf("amount")} value={it.amount ?? ""} onChange={(e) => upd(i, { amount: e.target.value === "" ? null : Number(e.target.value) })} />
                      <Input className="h-8" type="number" min={0} dir="ltr" placeholder="%" value={it.percent ?? ""} onChange={(e) => upd(i, { percent: e.target.value === "" ? null : Number(e.target.value) })} />
                      <div className="flex items-center gap-1">
                        <span title={tf("recurring")}><Switch checked={it.recurring} onChange={(v) => upd(i, { recurring: v })} /></span>
                        <Button size="icon" variant="ghost" className="size-8" aria-label={t("a.delete")} onClick={() => { if (it.id) setRemoved((r) => [...r, it.id!]); setItems((xs) => xs.filter((_, j) => j !== i)); }}><Trash /></Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <aside className="space-y-2 md:border-s md:border-border md:ps-5">
            <h3 className="text-[13px] font-semibold text-muted">{t("sal.preview")}</h3>
            {(preview ?? []).map((l) => (
              <div key={l.shift} className="rounded-lg bg-surface-2 p-3 text-[12.5px]">
                <div className="mb-1 flex items-center gap-1.5 text-muted">{l.shift === "evening" ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}{to(l.shift)}</div>
                {(["nominal", "allowances", "deductions"] as const).map((k) => (
                  <div key={k} className="flex justify-between"><span className="text-muted">{tf(k)}</span><span className={cn("tabular", k === "deductions" && "text-danger")} dir="ltr">{fmtNum(l[k])}</span></div>
                ))}
                <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold"><span>{tf("net")}</span><span className="tabular" dir="ltr">{fmtNum(l.net)}</span></div>
              </div>
            ))}
            {net !== null && preview && preview.length > 1 && (
              <div className="flex items-baseline justify-between rounded-lg bg-primary px-3 py-2 text-primary-fg"><span className="text-[12px]">{t("sal.total")}</span><b className="tabular text-[17px]" dir="ltr">{fmtNum(net)}</b></div>
            )}
          </aside>
        </div>
      )}
    </Dialog>
  );
}
