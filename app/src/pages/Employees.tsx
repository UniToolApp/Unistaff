import { ArrowLeft, ArrowRight, Camera, FileSignature, FolderOpen, ImageUp, Moon, Pencil, Plus, Printer, ScanLine, Sun, Trash, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Cell } from "../components/records/fields";
import { SalaryEditor } from "../components/records/SalaryEditor";
import { Papers } from "../components/records/Papers";
import { ScanDialog } from "../components/records/ScanDialog";
import { KindView } from "../components/records/KindView";
import { Attachments, NEW_KEYS, RecordForm, visible } from "../components/records/RecordForm";
import { Badge, toneOf } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, PageHeader } from "../components/ui/card";
import { Checkbox } from "../components/ui/controls";
import { Dialog } from "../components/ui/dialog";
import { useMenu } from "../components/ui/menu";
import { EmptyState, SkeletonRows, Tabs } from "../components/ui/misc";
import { useToast } from "../components/ui/toast";
import { useDropTarget } from "../lib/drop";
import { useSortable } from "../lib/arrange";
import { api, call } from "../lib/engine";
import { pickFiles, type Picked } from "../lib/files";
import { errorText, useI18n, type Key } from "../lib/i18n";
import { useJob } from "../lib/job";
import { useNav } from "../lib/navprefs";
import { recordHref } from "../lib/pages";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { cn, fmtDate, fmtMonth, fmtNum, logVal, thisMonth } from "../lib/utils";
import { TemplateDialog } from "./Documents";

const TABS_KEY = "unistaff.openEmployees";

/** Browser-like tabs for open employee files: gliding underline, drag to reorder, middle-click closes. */
function useOpenTabs() {
  const [tabs, setTabs] = useState<{ id: number; name: string }[]>(() => { try { return JSON.parse(localStorage.getItem(TABS_KEY) || "[]"); } catch { return []; } });
  useEffect(() => { localStorage.setItem(TABS_KEY, JSON.stringify(tabs)); }, [tabs]);
  const add = (id: number, name: string) => setTabs((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? { id, name } : x)) : [...l.slice(-7), { id, name }]));
  const close = (id: number) => setTabs((l) => l.filter((x) => x.id !== id));
  return { tabs, setTabs, add, close };
}

function RecordTabs({ tabs, active, onClose, onReorder }: { tabs: { id: number; name: string }[]; active: number | null; onClose: (id: number) => void; onReorder: (t: { id: number; name: string }[]) => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ x: number; w: number } | null>(null);
  const sort = useSortable((from, to) => {
    const l = [...tabs]; const a = l.findIndex((y) => String(y.id) === from); const b = l.findIndex((y) => String(y.id) === to);
    if (a < 0 || b < 0) return;
    const [m] = l.splice(a, 1); l.splice(b, 0, m); onReorder(l);
  });
  const [closing, setClosing] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    setLine(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, [active, tabs]);
  if (!tabs.length) return null;
  const close = (id: number) => { setClosing(id); setTimeout(() => { setClosing(null); onClose(id); if (id === active) navigate("employees"); }, 200); };
  return (
    <div ref={ref} role="tablist" className="relative mb-5 flex items-end gap-1 overflow-x-auto border-b border-border">
      <a href="#/employees" role="tab" aria-selected={active === null} className={cn("shrink-0 px-3 pb-2 pt-1 text-[13px]", active === null ? "font-semibold" : "text-muted hover:text-fg")}>{t("emp.title")}</a>
      {tabs.map((x) => (
        <div key={x.id} role="tab" aria-selected={x.id === active} data-sort-id={x.id} data-sort-group="emp-tabs" onPointerDown={sort.start(String(x.id), "emp-tabs")}
          onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); close(x.id); } }}
          className={cn("group flex max-w-[200px] shrink-0 items-center gap-1.5 overflow-hidden rounded-t-md pb-2 pe-1.5 ps-3 pt-1 text-[13px] transition-[max-width,opacity] duration-200",
            x.id === active ? "font-semibold" : "text-muted hover:bg-surface-2/60 hover:text-fg", closing === x.id && "max-w-0 opacity-0")}>
          <a href={`#/employees/${x.id}`} className="truncate">{x.name}</a>
          <button type="button" aria-label={t("a.close")} onClick={() => close(x.id)} className="grid size-5 place-items-center rounded text-muted opacity-60 hover:bg-surface-2 hover:opacity-100"><X className="size-3" /></button>
        </div>
      ))}
      {line && <span className="absolute bottom-0 h-[2px] rounded-full bg-accent transition-[left,width] duration-300 ease-[var(--ease-out)]" style={{ left: line.x, width: line.w }} />}
    </div>
  );
}

export default function Employees({ route }: { route: string[] }) {
  const { t, lang } = useI18n();
  const { schema, can } = useSession();
  const job = useJob();
  const ot = useOpenTabs();
  const [importOpen, setImportOpen] = useState(false);
  const [creating, setCreating] = useState(route[1] === "new");
  const [reload, setReload] = useState(0);
  useEffect(() => { setCreating(route[1] === "new"); }, [route[1]]); // eslint-disable-line
  const id = route[1] && /^\d+$/.test(route[1]) ? Number(route[1]) : null;
  if (id) return <><RecordTabs tabs={ot.tabs} active={id} onClose={ot.close} onReorder={ot.setTabs} /><EmployeeFile id={id} onName={(n) => ot.add(id, n)} onMissing={() => ot.close(id)} /></>;
  return (
    <>
      <RecordTabs tabs={ot.tabs} active={null} onClose={ot.close} onReorder={ot.setTabs} />
      <PageHeader title={t("emp.title")} subtitle={t("emp.sub")}
        actions={can("hr", "write") && <Button onClick={() => setImportOpen(true)}><Upload />{t("a.import")}</Button>} />
      <KindView kind="employees" reloadKey={reload} onOpen={(r) => navigate("employees", r.id)}
        extraMenu={(r) => [
          { label: t("a.viewFile"), icon: FolderOpen, run: () => navigate("employees", r.id) },
          { label: t("emp.file.print"), icon: Printer, run: () => void job.exportFile({ method: "reports.export", params: { name: "employee_file", params: { employee_id: r.id }, format: "pdf", lang }, name: r.full_name, ext: "pdf" }) },
        ]} />
      {schema.employees && <RecordForm kind={schema.employees} open={creating} initial={null}
        onClose={() => { setCreating(false); navigate("employees"); }} onSaved={(r) => { setCreating(false); navigate("employees", r.id); }} />}
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={() => setReload((x) => x + 1)} />
    </>
  );
}

function EmployeeFile({ id, onName, onMissing }: { id: number; onName: (n: string) => void; onMissing: () => void }) {
  const { t, tf, tk, to, lang } = useI18n();
  const { schema, can } = useSession();
  const job = useJob();
  const nav = useNav();
  const openMenu = useMenu();
  const toast = useToast();
  const { data: p, loading, reload, error } = useAsync<any>(() => api.profile(id), [id]);
  const [tab, setTab] = useState<"overview" | "info" | "papers" | "all" | "finance">("overview");
  const [photoScan, setPhotoScan] = useState(false);
  const [edit, setEdit] = useState(false);
  const [addKind, setAddKind] = useState<string | null>(null);
  const [tpl, setTpl] = useState(false);
  const [sal, setSal] = useState(false);
  useEffect(() => {
    if (!p) return;
    onName(p.employee.full_name);
    if (nav.prefs.pinLast) nav.setPinned({ kind: "employees", id, title: p.employee.full_name });
  }, [p?.employee?.full_name]); // eslint-disable-line
  useEffect(() => { if (error?.code === "not_found") onMissing(); }, [error]); // eslint-disable-line
  const setPhoto = async (f: Picked) => {
    try { await call("employees.setPhoto", { id, data: f.data, path: f.path }); reload(); toast.success(t("c.saved")); } catch (er) { toast.error(errorText(t, er)); }
  };
  if (loading && !p) return <SkeletonRows rows={8} />;
  if (error || !p) return <EmptyState title={errorText(t, error)} action={<Button onClick={() => navigate("employees")}>{t("a.back")}</Button>} />;
  const e = p.employee;
  const c = p.career;
  const writable = can("hr", "write");
  const addables = ["documents", "leaves", "attendance", "assignments", "recognition", "promotions", "transfers", "training", "evaluations", "contracts", "retirements", "assets", "tasks",
    ...(can("finance", "write") ? ["payroll_items", "advances"] : [])];
  const ArrowBack = lang === "ar" ? ArrowRight : ArrowLeft;
  const info = (k: string) => (
    <div key={k} className="min-w-0"><div className="text-[11.5px] text-muted">{tf(k)}</div>
      <div className="truncate text-[13.5px]"><Cell f={schema.employees?.fields.find((f) => f.key === k)} row={e} k={k} /></div></div>
  );
  return (
    <>
      {e.deleted_at && (
        <div className="mb-5 flex items-center gap-3 rounded-lg bg-danger-soft px-4 py-2.5 text-[13px] text-danger"><Trash className="size-4" /><span className="flex-1">{t("emp.file.deleted")}</span>
          {writable && <Button size="sm" onClick={async () => { try { await api.restore("employees", [id]); reload(); } catch (er) { toast.error(errorText(t, er)); } }}>{t("a.restore")}</Button>}</div>
      )}
      <div className="mb-6 flex flex-wrap items-start gap-4 border-b border-border pb-5">
        <Button size="icon" variant="ghost" aria-label={t("a.back")} title={t("a.back")} onClick={() => navigate("employees")}><ArrowBack /></Button>
        <Avatar photo={p.photo} name={e.full_name} writable={writable} onMenu={(ev) => openMenu(ev, [
          { label: t("emp.photo.upload"), icon: ImageUp, run: async () => {
            const [f] = await pickFiles({ multiple: false, extensions: ["png", "jpg", "jpeg", "webp", "bmp"], name: "Images" });
            if (f) await setPhoto(f);
          } },
          { label: t("emp.photo.scan"), icon: ScanLine, run: () => setPhotoScan(true) },
          ...(p.photo ? ["sep" as const, { label: t("emp.photo.remove"), icon: Trash, danger: true, run: async () => { try { await call("employees.removePhoto", { id }); reload(); } catch (er) { toast.error(errorText(t, er)); } } }] : []),
        ])} />
        <div className="min-w-0 flex-1">
          <h1 className="font-kufi text-[22px] font-bold leading-snug">{e.full_name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <span>{e.job_title}</span>·<span>{to(e.degree)}{e.specialization ? ` — ${e.specialization}` : ""}</span>
            {e.emp_no && <><span>·</span><span dir="ltr">#{e.emp_no}</span></>}
            <Badge tone={toneOf(e.status)} dot>{to(e.status)}</Badge>
            {(e.degree === "bachelor" || e.shift !== "morning") && e.shift && <Badge tone={e.shift === "morning" ? "neutral" : "warning"}>{e.shift === "evening" ? <Moon className="size-3" /> : <Sun className="size-3" />}{to(e.shift)}</Badge>}
            {e.grade != null && <Badge>{t("set.grade", { n: e.grade })}{e.stage != null ? ` / ${e.stage}` : ""}</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {writable && <Button onClick={(ev) => openMenu(ev, addables.map((k) => ({ label: t(NEW_KEYS[k] ?? "a.new") + (NEW_KEYS[k] ? "" : " · " + tk(k)), run: () => setAddKind(k) })))}><Plus />{t("emp.file.addTo")}</Button>}
          <Button onClick={() => setTpl(true)}><FileSignature />{t("doc.fromTemplate")}</Button>
          <Button onClick={() => void job.exportFile({ method: "reports.export", params: { name: "employee_file", params: { employee_id: id }, format: "pdf", lang }, name: e.full_name, ext: "pdf" })}><Printer />{t("a.print")}</Button>
          {writable && <Button variant="primary" onClick={() => setEdit(true)}><Pencil />{t("a.edit")}</Button>}
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "overview", label: t("emp.file.tabs.overview") }, { value: "info", label: t("emp.file.tabs.info") },
        { value: "papers", label: t("emp.file.tabs.papers"), count: p.counts.personal_docs || undefined },
        { value: "all", label: t("emp.file.tabs.all"), count: p.timeline.length },
        ...(p.salary ? [{ value: "finance" as const, label: t("emp.file.tabs.finance") }] : []),
      ]} />
      <div key={tab} className="u-fade">
        {tab === "overview" && (
          <div className="u-stagger grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            <Card><CardHeader title={t("emp.file.service")} />
              <div className="grid grid-cols-2 gap-4 p-5">
                <Big label={t("emp.file.service")} value={c.service ? t("emp.file.serviceVal", { y: c.service.years, m: c.service.months, d: c.service.days }) : "—"} />
                <Big label={t("emp.file.age")} value={c.age ?? "—"} />
                <Big label={t("emp.file.nextBonus")} value={c.nextBonus ? fmtDate(c.nextBonus, lang) : "—"} tone={c.bonusStatus}
                  sub={c.bonusThanks ? t("emp.file.thanksShort", { n: c.bonusThanks }) : undefined} />
                <Big label={t("emp.file.nextPromotion")} value={c.nextPromotion ? fmtDate(c.nextPromotion, lang) : "—"} tone={c.promotionStatus}
                  sub={c.promotionThanks ? t("emp.file.thanksShort", { n: c.promotionThanks }) : undefined} />
                <Big label={t("emp.file.retirement")} value={c.retirement ? fmtDate(c.retirement, lang) : "—"} tone={c.retirementStatus} />
                <Big label={tf("hire_date")} value={e.hire_date ? fmtDate(e.hire_date, lang) : "—"} />
              </div>
            </Card>
            <Card><CardHeader title={t("emp.file.leave", { y: p.leave.year })} />
              <div className="space-y-3 p-5">
                {(["ordinary", "sick", "special"] as const).map((k) => {
                  const b = p.leave[k];
                  const pct = b.entitled ? Math.min(100, ((b.used + b.pending) / b.entitled) * 100) : 0;
                  return (
                    <div key={k}>
                      <div className="mb-1 flex justify-between text-[12.5px]"><span>{to(k)}</span><span className="tabular text-muted">{b.remaining} / {b.entitled}</span></div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className={cn("u-grow-x h-full rounded-full", pct >= 100 ? "bg-danger" : "bg-accent")} style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
                <div className="flex justify-between border-t border-border pt-2 text-[12.5px] text-muted"><span>{to("unpaid")}</span><span className="tabular">{t("lv.days", { n: p.leave.unpaid.used })}</span></div>
              </div>
            </Card>
            {p.salary && (
              <Card className="lg:col-span-2 2xl:col-span-1"><CardHeader title={t("emp.file.salary")} description={fmtMonth(thisMonth(), lang)}
                actions={can("finance", "write") && <Button size="sm" variant="ghost" onClick={() => setSal(true)}><Pencil />{t("sal.edit")}</Button>} />
                <div className="space-y-3 p-5">
                  {p.salary.map((ln: any) => (
                    <div key={ln.shift} className="rounded-lg bg-surface-2 p-3">
                      <div className="mb-1 flex items-center gap-2 text-[12.5px] text-muted">{ln.shift === "evening" ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}{t(ln.shift === "evening" ? "pay.evening" : "pay.morning")}</div>
                      <div className="flex items-baseline justify-between"><span className="text-[12px] text-muted">{tf("net")}</span><span className="tabular text-[20px] font-bold" dir="ltr">{fmtNum(ln.net)}</span></div>
                      <div className="mt-1 grid grid-cols-3 gap-2 text-[11.5px] text-muted"><span>{tf("nominal")}: <b className="tabular text-fg">{fmtNum(ln.nominal)}</b></span>
                        <span>{tf("allowances")}: <b className="tabular text-fg">{fmtNum(ln.allowances)}</b></span><span>{tf("deductions")}: <b className="tabular text-fg">{fmtNum(ln.deductions)}</b></span></div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            <Card className="lg:col-span-2 2xl:col-span-3"><CardHeader title={t("c.timeline")} actions={<Button size="sm" variant="ghost" onClick={() => setTab("all")}>{t("c.showIn")}</Button>} />
              <Timeline items={p.timeline.slice(0, 8)} onPapers={() => setTab("papers")} />
            </Card>
            <Card className="lg:col-span-2 2xl:col-span-3 p-5"><Attachments entity="employees" entityId={id} writable={writable} compact /></Card>
          </div>
        )}
        {tab === "info" && (
          <Card className="p-5">
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              {schema.employees?.fields.filter((f) => visible(f, e, schema.employees) && f.key !== "notes").map((f) => info(f.key))}
            </div>
            {e.notes && <div className="mt-5 border-t border-border pt-4 text-[13px]"><div className="text-[11.5px] text-muted">{tf("notes")}</div><p className="whitespace-pre-wrap">{e.notes}</p></div>}
          </Card>
        )}
        {tab === "papers" && <Papers employeeId={id} employeeName={e.full_name} onChanged={reload} />}
        {tab === "all" && (
          <div className="space-y-6">
            <Card><Timeline items={p.timeline} onPapers={() => setTab("papers")} /></Card>
            {["documents", "leaves", "recognition", "promotions", "assignments", "training", "transfers", "attendance"].filter((k) => p.counts[k]).map((k) => (
              <div key={k}>
                <h3 className="mb-2 text-[14.5px] font-semibold">{tk(k)}</h3>
                <KindView kind={k} employeeId={id} compact onChanged={reload} />
              </div>
            ))}
          </div>
        )}
        {tab === "finance" && p.payrollHistory && (
          <div className="grid gap-4 xl:grid-cols-2">
            {can("finance", "write") && (
              <Card className="flex flex-wrap items-center gap-4 p-4 xl:col-span-2">
                {(p.salary ?? []).map((ln: any) => (
                  <div key={ln.shift} className="min-w-40"><div className="text-[12px] text-muted">{t(ln.shift === "evening" ? "pay.evening" : "pay.morning")} · {tf("net")}</div>
                    <div className="tabular text-[20px] font-bold">{fmtNum(ln.net)}</div></div>
                ))}
                <span className="flex-1" />
                <Button variant="primary" onClick={() => setSal(true)}><Pencil />{t("sal.edit")}</Button>
              </Card>
            )}
            <Card><CardHeader title={t("emp.file.payHistory")} />
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-[13px]"><thead className="sticky top-0 bg-surface-2 text-[12px] text-muted"><tr>
                  {["month", "shift", "gross", "deductions", "net"].map((k) => <th key={k} className="px-4 py-2 text-start font-semibold">{k === "month" ? t("c.month") : tf(k)}</th>)}</tr></thead>
                  <tbody>{p.payrollHistory.map((r: any, i: number) => (
                    <tr key={i} className="border-t border-border"><td className="px-4 py-2">{fmtMonth(r.month, lang)}</td><td className="px-4 py-2">{to(r.shift)}</td>
                      <td className="px-4 py-2 tabular">{fmtNum(r.gross)}</td><td className="px-4 py-2 tabular">{fmtNum(r.deductions)}</td>
                      <td className="px-4 py-2 font-semibold tabular">{fmtNum(r.net)}</td></tr>))}</tbody></table>
                {!p.payrollHistory.length && <div className="py-6 text-center text-[12.5px] text-muted">{t("c.noResults")}</div>}
              </div>
            </Card>
            <Card><CardHeader title={t("emp.file.history")} />
              <ul className="max-h-96 divide-y divide-border overflow-y-auto">
                {p.salaryLog.map((r: any) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-[13px]"><span className="w-28 shrink-0 text-[12px] text-muted">{fmtDate(r.ts, lang)}</span>
                    <span className="flex-1">{tf(r.field)}</span><span className="tabular text-muted" dir="ltr">{logVal(r.field, r.old_value, to)} → <b className="text-fg">{logVal(r.field, r.new_value, to)}</b></span></li>))}
                {!p.salaryLog.length && <li className="py-6 text-center text-[12.5px] text-muted">{t("c.noResults")}</li>}
              </ul>
            </Card>
            <div className="xl:col-span-2"><h3 className="mb-2 text-[14.5px] font-semibold">{tk("payroll_items")}</h3><KindView kind="payroll_items" employeeId={id} compact onChanged={reload} /></div>
            <div className="xl:col-span-2"><h3 className="mb-2 text-[14.5px] font-semibold">{tk("advances")}</h3><KindView kind="advances" employeeId={id} compact onChanged={reload} /></div>
          </div>
        )}
      </div>
      {schema.employees && <RecordForm kind={schema.employees} open={edit} initial={edit ? e : null} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />}
      {addKind && schema[addKind] && <RecordForm kind={schema[addKind]} open initial={{ employee_id: id }}
        onClose={() => setAddKind(null)} onSaved={() => { setAddKind(null); reload(); }} />}
      <TemplateDialog open={tpl} onClose={() => setTpl(false)} employeeId={id} />
      <ScanDialog open={photoScan} photo name={e.full_name} onClose={() => setPhotoScan(false)} onDone={(f) => setPhoto(f)} />
      <SalaryEditor employeeId={sal ? id : null} onClose={() => setSal(false)} onSaved={() => { setSal(false); reload(); }} />
    </>
  );
}

function Avatar({ photo, name, writable, onMenu }: { photo?: string | null; name: string; writable: boolean; onMenu: (e: React.MouseEvent) => void }) {
  const { t } = useI18n();
  const body = photo
    ? <img src={photo} alt="" className="size-full object-cover" draggable={false} />
    : <span className="font-kufi text-[24px] font-bold text-accent-strong">{name?.[0]}</span>;
  if (!writable) return <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-accent-soft">{body}</div>;
  return (
    <button onClick={onMenu} onContextMenu={(e) => { e.preventDefault(); onMenu(e); }} title={t("emp.photo.change")} aria-label={t("emp.photo.change")}
      className="group relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-accent-soft outline-none ring-accent focus-visible:ring-2">
      {body}
      <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100"><Camera className="size-5" /></span>
    </button>
  );
}

function Big({ label, value, tone, sub }: { label: string; value: React.ReactNode; tone?: string; sub?: string }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className="flex flex-wrap items-center gap-2 text-[15px] font-semibold tabular">{value}
        {tone && ["due", "soon"].includes(tone) && <Badge tone={tone === "due" ? "danger" : "warning"}>{t(`car.status.${tone}` as Key)}</Badge>}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

function Timeline({ items, onPapers }: { items: any[]; onPapers?: () => void }) {
  const { tk, to, lang, t } = useI18n();
  if (!items.length) return <div className="py-8 text-center text-[12.5px] text-muted">{t("c.noResults")}</div>;
  return (
    <ol className="u-stagger relative px-5 py-4">
      {items.map((it) => (
        <li key={it.kind + it.id} className="relative flex gap-4 pb-4 ps-5 before:absolute before:inset-y-0 before:start-[5px] before:w-px before:bg-border last:pb-0 last:before:hidden">
          <span className="absolute start-0 top-1.5 size-[11px] rounded-full border-2 border-accent bg-surface" />
          <span className="w-28 shrink-0 text-[12px] tabular text-muted">{it.date ? fmtDate(it.date, lang) : "—"}</span>
          <a href={it.kind === "personal_docs" ? undefined : recordHref(it.kind, it.id)} onClick={it.kind === "personal_docs" ? onPapers : undefined} className="min-w-0 flex-1 hover:text-accent">
            <span className="me-2 text-[12px] text-muted">{tk(it.kind)}</span>
            <span className="text-[13px]">{to(it.title) || to(it.type)}</span>
          </a>
          {it.type && it.type !== it.title && <Badge tone={toneOf(it.type)}>{to(it.type)}</Badge>}
          {it.status && <Badge tone={toneOf(it.status)} dot>{to(it.status)}</Badge>}
        </li>
      ))}
    </ol>
  );
}

function ImportDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { t, tf } = useI18n();
  const toast = useToast();
  const [prev, setPrev] = useState<any>(null);
  const [skip, setSkip] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setPrev(null); }, [open]);
  const load = async (f: Picked[]) => {
    if (!f[0]) return;
    setBusy(true);
    try { setPrev(await call("employees.importPreview", { path: f[0].path, data: f[0].data, name: f[0].name })); } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  useDropTarget(open ? load : null);
  const commit = async () => {
    setBusy(true);
    try {
      const r: any = await call("employees.importCommit", { rows: prev.rows.filter((x: any) => !x.error), skip_duplicates: skip });
      toast.success(t("emp.import.done", { n: r.added }) + (r.skipped ? ` · ${t("emp.import.skipped", { n: r.skipped })}` : ""));
      if (r.failed?.length) toast.error(t("emp.import.failed", { n: r.failed.length, l: r.failed.slice(0, 8).map((x: any) => x.line).join("، ") }));
      onDone(); onClose();
    } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={t("emp.import.title")} width={prev ? 960 : 520}
      footer={<><Button onClick={onClose}>{t("a.cancel")}</Button>{prev && <Button variant="primary" loading={busy} disabled={!prev.ok} onClick={commit}>{t("a.import")}</Button>}</>}>
      {!prev ? (
        <div className="text-center">
          <p className="mb-5 text-[13px] text-muted">{t("emp.import.text")}</p>
          <Button variant="subtle" size="lg" loading={busy} onClick={async () => load(await pickFiles({ multiple: false, extensions: ["xlsx", "xls", "csv"] }))}><Upload />{t("emp.import.choose")}</Button>
          <div className="mt-4 text-[12px] text-muted">{t("c.dropFiles")}</div>
        </div>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-4">
            <span className="text-[13px] font-medium">{t("emp.import.ready", { ok: prev.ok, total: prev.total })}</span>
            <Checkbox checked={skip} onChange={setSkip} label={t("emp.import.skipDup")} />
          </div>
          <div className="max-h-[calc(50*var(--vh))] overflow-auto rounded-lg border border-border">
            <table className="w-full text-[12.5px]"><thead className="sticky top-0 bg-surface-2"><tr><th className="px-3 py-2 text-start">#</th>
              {prev.columns.map((c: string) => <th key={c} className="whitespace-nowrap px-3 py-2 text-start font-semibold text-muted">{tf(c)}</th>)}<th /></tr></thead>
              <tbody>{prev.rows.map((r: any) => (
                <tr key={r.line} className={cn("border-t border-border", r.error && "bg-danger-soft/50")}>
                  <td className="px-3 py-1.5 text-muted">{r.line}</td>
                  {prev.columns.map((c: string) => <td key={c} className={cn("whitespace-nowrap px-3 py-1.5", r.error?.field === c && "font-semibold text-danger")}>{String(r.record[c] ?? "")}</td>)}
                  <td className="px-3 py-1.5">{r.error ? <Badge tone="danger">{r.error.field ? `${tf(r.error.field)}: ${errorText(t, r.error)}` : errorText(t, r.error)}</Badge> : r.duplicate ? <Badge tone="warning">{t("emp.import.dup")}</Badge> : null}</td>
                </tr>))}</tbody></table>
          </div>
        </>
      )}
    </Dialog>
  );
}
