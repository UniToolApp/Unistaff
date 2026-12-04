import { Fingerprint, Link2, Settings2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { call } from "../../lib/engine";
import { pickFiles, type Picked } from "../../lib/files";
import { useDropTarget } from "../../lib/drop";
import { errorText, useI18n, type Key } from "../../lib/i18n";
import { navigate } from "../../lib/router";
import { cn, fmtDate } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Field, Segmented, Switch } from "../ui/controls";
import { Dialog } from "../ui/dialog";
import { Select } from "../ui/select";
import { useToast } from "../ui/toast";
import { RefPicker } from "./fields";

type Status = "present" | "late" | "absent" | "leave";
const TONE: Record<Status, "success" | "warning" | "danger" | "neutral"> = { present: "success", late: "warning", absent: "danger", leave: "neutral" };

/** Read the fingerprint device's Excel export and record lateness and absence for each work day. */
export function FingerprintImport({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [file, setFile] = useState<Picked | null>(null);
  const [res, setRes] = useState<any>(null);
  const [cols, setCols] = useState<{ headers: string[]; mapping: Record<string, number> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState<string>("");
  const [filter, setFilter] = useState<"" | Status>("");
  const [approve, setApprove] = useState(false);
  const [links, setLinks] = useState<Record<string, number | null>>({});

  const load = async (f: Picked, mapping?: Record<string, number>) => {
    setFile(f); setBusy(true);
    try {
      const r = await call<any>("attendance.fpPreview", { path: f.path, data: f.data, name: f.name, mapping });
      setRes(r); setCols(null); setDay((d) => (r.days.includes(d) ? d : ""));
    } catch (e: any) {
      if (e?.code === "fp_columns" || e?.code === "fp_no_punches") setCols({ headers: e.data?.headers ?? [], mapping: e.data?.mapping ?? {} });
      toast.error(errorText(t, e));
    } finally { setBusy(false); }
  };
  useDropTarget(open && !busy ? (fs) => { if (fs[0]) void load(fs[0]); } : null);

  const reset = () => { setFile(null); setRes(null); setCols(null); setDay(""); setFilter(""); setLinks({}); };
  const close = () => { reset(); onClose(); };

  const rows: any[] = useMemo(() => (res?.rows ?? []).filter((r: any) => (!day || r.date === day) && (!filter || r.status === filter)), [res, day, filter]);
  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, leave: 0 } as Record<Status, number>;
    for (const r of res?.rows ?? []) if (!day || r.date === day) c[r.status as Status]++;
    return c;
  }, [res, day]);
  const toWrite = (res?.rows ?? []).filter((r: any) => (r.status === "late" || r.status === "absent") && !r.recorded && (!day || r.date === day));

  const link = async (fp: string) => {
    const emp = links[fp];
    if (!emp || !file) return;
    try { await call("attendance.fpLink", { employee_id: emp, fingerprint_id: fp }); await load(file); toast.success(t("fp.linked")); } catch (e) { toast.error(errorText(t, e)); }
  };
  const commit = async () => {
    setBusy(true);
    try {
      const r = await call<{ added: number; skipped: number }>("attendance.fpImport", { rows: toWrite, approved: approve });
      toast.success(t("fp.done", { n: r.added }));
      onDone(); close();
    } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };

  const rl = res?.rules;
  return (
    <Dialog open={open} onClose={close} width={res ? 1080 : 620} title={t("fp.title")}
      footer={res ? <>
        <span className="me-auto flex items-center gap-3 text-[12.5px] text-muted">
          <Switch checked={approve} onChange={setApprove} label={t("fp.approve")} />
        </span>
        <Button onClick={reset}>{t("fp.other")}</Button>
        <Button variant="primary" loading={busy} disabled={!toWrite.length} onClick={() => void commit()}>{t("fp.import", { n: toWrite.length })}</Button>
      </> : undefined}>
      {!res ? (
        <div>
          <button onClick={async () => { const [f] = await pickFiles({ multiple: false, extensions: ["xlsx", "xls", "csv", "txt"], name: "Excel" }); if (f) void load(f); }}
            className="u-press flex w-full flex-col items-center rounded-xl border-2 border-dashed border-border-strong px-6 py-10 text-center hover:border-accent hover:bg-accent-soft/30">
            <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-strong"><Fingerprint className="size-7" /></span>
            <span className="text-[14.5px] font-semibold">{busy ? t("fp.reading") : t("fp.pick")}</span>
            <span className="mt-1 max-w-md text-[12.5px] text-muted">{t("fp.pickText")}</span>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] text-accent"><Upload className="size-4" />{t("c.dropFiles")}</span>
          </button>
          {cols && file && (
            <div className="mt-5 rounded-lg border border-border p-4">
              <div className="mb-3 text-[13px] font-semibold">{t("fp.mapTitle")}</div>
              <div className="grid gap-3 sm:grid-cols-3">
                {(["id", "name", "datetime", "date", "in", "out"] as const).map((k) => (
                  <Field key={k} label={t(`fp.col.${k}` as Key)}>
                    <Select clearable value={cols.mapping[k] !== undefined ? String(cols.mapping[k]) : null} placeholder="—"
                      options={cols.headers.map((h, i) => ({ value: String(i), label: h || `#${i + 1}` }))}
                      onChange={(v) => setCols((c) => c && ({ ...c, mapping: Object.fromEntries(Object.entries({ ...c.mapping, [k]: v === null ? undefined : Number(v) }).filter(([, x]) => x !== undefined)) as Record<string, number> }))} />
                  </Field>
                ))}
              </div>
              <div className="mt-4 flex justify-end"><Button variant="primary" loading={busy} onClick={() => void load(file, cols.mapping)}>{t("fp.retry")}</Button></div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            <Badge>{file?.name}</Badge>
            <span>{t("fp.rulesLine", { s: rl.morningStart, g: rl.graceMinutes, a: rl.absentAfterMinutes })}</span>
            <button className="inline-flex items-center gap-1 text-accent hover:underline" onClick={() => { close(); navigate("settings", "rules"); }}><Settings2 className="size-3.5" />{t("fp.editRules")}</button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {["", ...res.days].map((d: string) => {
              const s = d ? res.summary[d] : null;
              return (
                <button key={d || "all"} onClick={() => setDay(d)}
                  className={cn("u-press shrink-0 rounded-lg border px-3 py-2 text-start", day === d ? "border-primary bg-primary text-primary-fg" : "border-border hover:bg-surface-2")}>
                  <div className="text-[12.5px] font-semibold">{d ? fmtDate(d, lang) : t("c.all")}</div>
                  {s && <div className={cn("mt-0.5 flex gap-2 text-[11px] tabular", day === d ? "opacity-85" : "text-muted")}>
                    <span>✓{s.present}</span><span className={day === d ? "" : "text-warning"}>⏱{s.late}</span><span className={day === d ? "" : "text-danger"}>✕{s.absent}</span></div>}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={filter} onChange={setFilter} options={[
              { value: "", label: `${t("c.all")} ${counts.present + counts.late + counts.absent + counts.leave}` },
              ...(["present", "late", "absent", "leave"] as Status[]).map((s) => ({ value: s, label: `${t(`fp.st.${s}` as Key)} ${counts[s]}` })),
            ]} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="max-h-[46vh] overflow-auto rounded-lg border border-border">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 bg-surface-2 text-[12px] text-muted"><tr>
                  {["c.employee", "fp.date", "fp.col.in", "fp.col.out", "fp.status"].map((k) => <th key={k} className="px-3 py-2 text-start font-semibold">{t(k as Key)}</th>)}
                </tr></thead>
                <tbody>
                  {rows.slice(0, 800).map((r) => (
                    <tr key={r.employee_id + r.date} className="border-t border-border">
                      <td className="px-3 py-1.5">{r.employee_name} <span className="text-[11px] text-muted">· <bdi>#{r.fp_id}</bdi></span></td>
                      <td className="px-3 py-1.5 text-muted">{fmtDate(r.date, lang)}</td>
                      <td className="px-3 py-1.5 tabular" dir="ltr" style={{ textAlign: "start" }}>{r.check_in ?? "—"}</td>
                      <td className="px-3 py-1.5 tabular" dir="ltr" style={{ textAlign: "start" }}>{r.check_out ?? "—"}</td>
                      <td className="px-3 py-1.5">
                        <Badge tone={TONE[r.status as Status]} dot>{t(`fp.st.${r.status}` as Key)}{r.late_minutes > 0 && ` · ${t("c.minutes", { n: r.late_minutes })}`}</Badge>
                        {r.recorded && <span className="ms-2 text-[11px] text-muted">{t("fp.recorded")}</span>}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={5} className="py-8 text-center text-muted">{t("c.noResults")}</td></tr>}
                </tbody>
              </table>
            </div>
            <aside className="space-y-2">
              <div className="text-[13px] font-semibold">{t("fp.unmatched", { n: res.unmatched.length })}</div>
              {!res.unmatched.length ? <div className="rounded-lg bg-success-soft px-3 py-2.5 text-[12.5px] text-success">{t("fp.allMatched")}</div> : (
                <>
                  <p className="text-[12px] text-muted">{t("fp.unmatchedHint")}</p>
                  <ul className="max-h-[38vh] space-y-2 overflow-y-auto">
                    {res.unmatched.map((u: any) => (
                      <li key={u.fp_id} className="rounded-lg border border-border p-2.5">
                        <div className="mb-1.5 flex items-center gap-2 text-[12.5px]"><b dir="ltr">#{u.fp_id}</b><span className="truncate text-muted">{u.name}</span></div>
                        <div className="flex gap-1.5">
                          <div className="min-w-0 flex-1"><RefPicker kind="employees" size="sm" value={links[u.fp_id] ?? null} onChange={(v) => setLinks((l) => ({ ...l, [u.fp_id]: v }))} placeholder={t("c.employee")} /></div>
                          <Button size="icon" variant="ghost" className="size-8" disabled={!links[u.fp_id]} aria-label={t("fp.link")} title={t("fp.link")} onClick={() => void link(u.fp_id)}><Link2 /></Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </aside>
          </div>
        </div>
      )}
    </Dialog>
  );
}
