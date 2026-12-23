import { ArchiveRestore, Copy, FileSpreadsheet, FileText, Paperclip, Pencil, Plus, RefreshCw, Search, Trash, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../../lib/engine";
import { errorText, useI18n } from "../../lib/i18n";
import { useJob } from "../../lib/job";
import { useNav } from "../../lib/navprefs";
import { useSession, type KindDef } from "../../lib/session";
import { leaveRecord } from "../../lib/router";
import { remember, undoStep, type Step } from "../../lib/undo";
import { useAsync } from "../../lib/useAsync";
import { cn, debounce, today } from "../../lib/utils";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { DatePicker } from "../ui/datepicker";
import { useConfirm } from "../ui/dialog";
import { useMenu, type MenuItem } from "../ui/menu";
import { EmptyState, SelectionBar, SkeletonRows } from "../ui/misc";
import { Select } from "../ui/select";
import { ColumnsButton, DataTable, useColumns, type Col } from "../ui/table";
import { useToast } from "../ui/toast";
import { Cell, RefPicker, useSuggestions } from "./fields";
import { NEW_KEYS, RecordForm } from "./RecordForm";

export interface KindViewProps {
  kind: string;
  employeeId?: number;
  fixed?: Record<string, unknown>;
  /** calculated state (active, ended, overdue), filtered by the engine */
  state?: string;
  /** records of this kind are only made from another page */
  noCreate?: boolean;
  newDefaults?: Record<string, unknown>;
  extraCols?: Col<any>[];
  extraMenu?: (r: any, reload: () => void) => MenuItem[];
  toolbar?: ReactNode;
  openId?: number | null;
  onOpen?: (r: any) => void;
  hideEmployeeFilter?: boolean;
  dateRange?: boolean;
  compact?: boolean;
  reloadKey?: unknown;
  rowClass?: (r: any) => string | undefined;
  onChanged?: () => void;
}

export function KindView(p: KindViewProps) {
  const { t, tf, tk, to, lang } = useI18n();
  const lists = useSuggestions();
  const { schema, can } = useSession();
  const kind = schema[p.kind] as KindDef | undefined;
  const toast = useToast();
  const confirm = useConfirm();
  const openMenu = useMenu();
  const job = useJob();
  const nav = useNav();
  const [q, setQ] = useState("");
  const [qLive, setQLive] = useState("");
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [emp, setEmp] = useState<number | null>(null);
  const [range, setRange] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const [sort, setSort] = useState<{ key: string; desc: boolean }>(p.kind === "employees" ? { key: "full_name", desc: false } : { key: kind?.date ?? "id", desc: true });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [trash, setTrash] = useState(false);
  const [form, setForm] = useState<{ open: boolean; rec: any | null }>({ open: false, rec: null });
  const newRec = () => setForm({ open: true, rec: { ...(p.newDefaults ?? {}), ...(p.employeeId ? { employee_id: p.employeeId } : {}) } });
  const writable = kind ? can(kind.group, "write") : false;
  const creatable = writable && !p.noCreate;
  // Ctrl+N: new record in the page's main list (not in the trash, not in an embedded list)
  useEffect(() => {
    if (p.compact || trash || !creatable) return;
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "n" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        newRec();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });
  const setQd = useMemo(() => debounce((v: string) => setQ(v), 220), []);

  const employeeId = p.employeeId ?? emp ?? undefined;
  const { data, loading, reload, error } = useAsync(
    () => kind ? api.list(p.kind, { q, filters: { ...filters, ...(p.fixed ?? {}) }, employee_id: employeeId, state: p.state ?? "", sort: sort.key, desc: sort.desc, deleted: trash, limit: 5000,
      date_from: range.from ?? "", date_to: range.to ?? "" }) : Promise.resolve({ total: 0, rows: [] }),
    [p.kind, q, JSON.stringify(filters), JSON.stringify(p.fixed), p.state, employeeId, sort.key, sort.desc, trash, range.from, range.to, p.reloadKey, !!kind],
  );
  useEffect(() => { setSelected(new Set()); }, [data]);

  const allCols: Col<any>[] = useMemo(() => {
    if (!kind) return [];
    const fieldCols = kind.fields.filter((f) => f.type !== "longtext" && !(p.employeeId && f.key === "employee_id"))
      .map((f) => ({ key: f.key, label: tf(f.key), render: (r: any) => <Cell f={f} row={r} k={f.key} />, align: (["money", "int", "percent"].includes(f.type) ? "end" : "start") as "end" | "start" }));
    const extra = [...(p.extraCols ?? []), { key: "attachments", label: t("c.files"), head: <Paperclip className="size-3.5" />, width: 44, sortable: false, render: (r: any) => r.attachments ? <span className="tabular text-[12px] text-muted">{r.attachments}</span> : null }];
    return [...fieldCols, ...extra];
  }, [kind, p.extraCols, p.employeeId, t, tf]);
  const defaultCols = useMemo(() => [...(kind?.columns ?? []).filter((c) => !(p.employeeId && c === "employee_id")), ...(p.extraCols ?? []).map((c) => c.key), "attachments"], [kind, p.extraCols, p.employeeId]);
  const cols = useColumns(`${p.kind}${p.employeeId ? ".emp" : ""}`, allCols, defaultCols);

  const open = useCallback(async (r: any) => {
    if (p.onOpen) return p.onOpen(r);
    try {
      const full = await api.get(p.kind, r.id);
      setForm({ open: true, rec: full });
      if (nav.prefs.pinLast) nav.setPinned({ kind: p.kind, id: r.id, title: String(full[kind?.title ?? "id"] ?? "") });
    } catch (e) { toast.error(errorText(t, e)); }
  }, [p, nav, kind, toast, t]);

  useEffect(() => { if (p.openId && kind) void open({ id: p.openId }); }, [p.openId, !!kind]); // eslint-disable-line

  const del = useCallback(async (ids: number[]) => {
    if (!writable || !ids.length) return;
    try {
      const r = await api.del(p.kind, ids);
      const after = () => { void reload(); p.onChanged?.(); };
      after();
      if (nav.pinned?.kind === p.kind && r.ids.includes(nav.pinned.id)) nav.setPinned(null);
      const step: Step = { undo: async () => { await api.restore(p.kind, r.ids); after(); }, redo: async () => { await api.del(p.kind, r.ids); after(); } };
      remember(step);
      toast.success(t("c.deleted", { n: r.ids.length }), { action: { label: t("a.undo"), run: () => { undoStep(step).catch((e) => toast.error(errorText(t, e))); } } });
    } catch (e) { toast.error(errorText(t, e)); }
  }, [writable, p, reload, toast, t, nav]);

  const restore = async (ids: number[]) => {
    try { await api.restore(p.kind, ids); reload(); p.onChanged?.(); toast.success(t("c.restored")); } catch (e) { toast.error(errorText(t, e)); }
  };
  const purge = async (ids: number[]) => {
    if (!(await confirm({ title: t("act.purge"), text: `${t("c.records", { n: ids.length })} — ${t(p.kind === "employees" ? "c.purgeEmployee" : "c.purgeText")}`, danger: true, confirm: t("a.delete") }))) return;
    try { await api.purge(p.kind, ids); reload(); } catch (e) { toast.error(errorText(t, e)); }
  };

  const exportRows = (format: "xlsx" | "pdf", ids?: number[]) =>
    job.exportFile({ method: "reports.exportKind", params: { kind: p.kind, ids: ids ?? (data?.rows ?? []).map((r: any) => r.id), format, lang, columns: cols.keys.filter((k) => k !== "attachments") },
      name: `${tk(p.kind)} ${today()}`, ext: format });

  const menu = (r: any, e: React.MouseEvent) => {
    const items: MenuItem[] = trash ? [
      { label: t("a.restore"), icon: ArchiveRestore, run: () => void restore([r.id]) },
      ...(can("admin", "write") ? ["sep" as const, { label: t("act.purge"), icon: Trash, danger: true, run: () => void purge([r.id]) }] : []),
    ] : [
      { label: writable ? t("a.edit") : t("a.open"), icon: Pencil, shortcut: "Enter", run: () => void open(r) },
      ...(p.extraMenu?.(r, reload) ?? []),
      ...(creatable ? [{ label: t("a.duplicate"), icon: Copy, run: async () => { try { await api.duplicate(p.kind, r.id); reload(); toast.success(t("c.saved")); } catch (er) { toast.error(errorText(t, er)); } } }] : []),
      { label: t("a.exportPdf"), icon: FileText, run: () => void exportRows("pdf", [r.id]) },
      ...(writable ? ["sep" as const, { label: t("a.delete"), icon: Trash, danger: true, shortcut: "Del", run: () => void del([r.id]) }] : []),
    ];
    openMenu(e, items);
  };

  if (!kind) return <SkeletonRows />;
  const filterDefs = kind.filters.map((k) => kind.fields.find((f) => f.key === k)!).filter((f) => f && f.type === "select" && !(p.fixed && f.key in p.fixed));
  const active = Object.values(filters).some(Boolean) || !!emp || !!range.from || !!range.to || !!qLive;
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute inset-y-0 start-2.5 my-auto size-4 text-muted" />
          <input value={qLive} placeholder={t("a.search")} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }}
            className="h-8 w-full rounded-md border border-border-strong/80 bg-surface pe-2 ps-8 text-[13px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/40" />
        </div>
        {filterDefs.map((f) => (
          <div key={f.key} className="w-40">
            <Select size="sm" clearable value={filters[f.key] ?? null} placeholder={tf(f.key)} options={(f.options ?? []).map((o) => ({ value: o, label: to(o) }))}
              onChange={(v) => setFilters((x) => ({ ...x, [f.key]: v }))} />
          </div>
        ))}
        {kind.filters.includes("department") && (lists.department?.length ?? 0) > 1 && (
          <div className="w-40">
            <Select size="sm" clearable search value={filters.department ?? null} placeholder={tf("department")} options={lists.department.map((o) => ({ value: o, label: o }))}
              onChange={(v) => setFilters((x) => ({ ...x, department: v }))} />
          </div>
        )}
        {!p.employeeId && !p.hideEmployeeFilter && kind.fields.some((f) => f.key === "employee_id") && (
          <div className="w-52"><RefPicker kind="employees" size="sm" value={emp} onChange={setEmp} placeholder={t("c.employee")} /></div>
        )}
        {p.dateRange && kind.date && (
          <>
            <div className="w-36"><DatePicker size="sm" value={range.from} onChange={(v) => setRange((r) => ({ ...r, from: v }))} placeholder={t("c.from")} /></div>
            <div className="w-36"><DatePicker size="sm" value={range.to} onChange={(v) => setRange((r) => ({ ...r, to: v }))} placeholder={t("c.to")} /></div>
          </>
        )}
        {active && <Button size="sm" variant="ghost" onClick={() => { setFilters({}); setEmp(null); setRange({ from: null, to: null }); setQ(""); setQLive(""); }}><X />{t("a.clear")}</Button>}
        <div className="ms-auto flex items-center gap-1">
          {p.toolbar}
          <span className="px-2 text-[12px] tabular text-muted">{t("c.records", { n: data?.total ?? 0 })}</span>
          <Button size="icon" variant="ghost" title={t("a.refresh")} aria-label={t("a.refresh")} onClick={() => reload()}><RefreshCw /></Button>
          <Button size="icon" variant="ghost" title={t("a.exportExcel")} aria-label={t("a.exportExcel")} onClick={() => void exportRows("xlsx")}><FileSpreadsheet /></Button>
          <Button size="icon" variant="ghost" title={t("a.exportPdf")} aria-label={t("a.exportPdf")} onClick={() => void exportRows("pdf")}><FileText /></Button>
          <ColumnsButton cols={cols} />
          {writable && <Button size="icon" variant="ghost" className={cn(trash && "bg-danger-soft text-danger hover:bg-danger-soft")} title={t(trash ? "c.trashBack" : "c.trash")} aria-label={t("c.trash")} aria-pressed={trash} onClick={() => setTrash((x) => !x)}><Trash /></Button>}
          {creatable && !trash && (
            <Button size="sm" variant="primary" onClick={newRec}>
              <Plus />{t(NEW_KEYS[p.kind] ?? "a.new")}
            </Button>
          )}
        </div>
      </div>
      {trash && (
        <div className="flex items-center gap-2 border-b border-border bg-danger-soft/60 px-4 py-2 text-[12.5px] text-danger"><Trash className="size-3.5" />{t("c.trashNote")}
          <button type="button" className="ms-auto font-semibold hover:underline" onClick={() => setTrash(false)}>{t("c.trashBack")}</button></div>
      )}
      {loading && !data ? <SkeletonRows /> : error ? (
        <div className="p-6 text-center text-[13px] text-danger">{errorText(t, error)}</div>
      ) : (
        <DataTable cols={cols.visible} rows={data?.rows ?? []} selected={selected} onSelect={setSelected} onOpen={trash ? undefined : open}
          onMenu={menu} sort={sort} onSort={(k) => setSort((s) => ({ key: k, desc: s.key === k ? !s.desc : false }))}
          onDelete={trash ? undefined : (ids) => void del(ids as number[])} rowClass={p.rowClass}
          maxHeight={p.compact ? "460px" : undefined}
          empty={<EmptyState small={p.compact} title={trash ? t("c.trashEmpty") : active ? t("c.noResults") : t("c.emptyList", { k: tk(p.kind) })}
            text={!trash && !active && creatable ? t("c.emptyListText") : undefined}
            action={!trash && !active && creatable ? <Button variant="subtle" onClick={newRec}><Plus />{t(NEW_KEYS[p.kind] ?? "a.new")}</Button> : undefined} />} />
      )}
      <SelectionBar count={selected.size} label={t("c.selected", { n: selected.size })} onClear={() => setSelected(new Set())}>
        {trash ? (
          <Button size="sm" variant="ghost" onClick={() => void restore([...selected])}><ArchiveRestore />{t("a.restore")}</Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => void exportRows("xlsx", [...selected])}><FileSpreadsheet />{t("a.exportExcel")}</Button>
            <Button size="sm" variant="ghost" onClick={() => void exportRows("pdf", [...selected])}><FileText />{t("a.exportPdf")}</Button>
            {writable && <Button size="sm" variant="danger" onClick={() => void del([...selected])}><Trash />{t("a.delete")}</Button>}
          </>
        )}
      </SelectionBar>
      <RecordForm kind={kind} open={form.open} initial={form.rec} onClose={() => { setForm({ open: false, rec: null }); if (p.openId) leaveRecord(); }}
        onSaved={() => { setForm({ open: false, rec: null }); if (p.openId) leaveRecord(); reload(); p.onChanged?.(); }} />
    </Card>
  );
}
