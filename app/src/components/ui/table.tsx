import { ArrowDown, ArrowUp, Check, Columns3, GripVertical, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSortable } from "../../lib/arrange";
import { useI18n } from "../../lib/i18n";
import { cn, uiZoom } from "../../lib/utils";
import { Button } from "./button";
import { Checkbox } from "./controls";
import { useMenu } from "./menu";
import { Popover } from "./select";

const fixed = (w?: number) => (w === undefined ? undefined : { width: w, minWidth: w, maxWidth: w });

export interface Col<R> { key: string; label: string; /** heading shown in place of the label */ head?: ReactNode; render?: (r: R) => ReactNode; width?: number; align?: "start" | "end" | "center"; sortable?: boolean; nowrap?: boolean }

/** Columns shown, hidden and ordered per table, remembered in localStorage. */
export function useColumns<R>(id: string, all: Col<R>[], defaults?: string[]) {
  const LS = `unistaff.cols.${id}`;
  const def = defaults ?? all.map((c) => c.key);
  const [keys, setKeys] = useState<string[]>(() => {
    try { const s = JSON.parse(localStorage.getItem(LS) || "null"); if (Array.isArray(s)) return s; } catch { /* ignore */ }
    return def;
  });
  useEffect(() => { localStorage.setItem(LS, JSON.stringify(keys)); }, [LS, keys]);
  const WS = `${LS}.w`;
  const [widths, setWidths] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem(WS) || "{}") || {}; } catch { return {}; } });
  useEffect(() => { localStorage.setItem(WS, JSON.stringify(widths)); }, [WS, widths]);
  const move = (from: string, to: string) => {
    if (!keys.includes(from) || !keys.includes(to)) return;
    const l = keys.filter((k) => k !== from);
    l.splice(keys.indexOf(to), 0, from);
    setKeys(l);
  };
  const visible = useMemo(() => keys.map((k) => all.find((c) => c.key === k)).filter(Boolean) as Col<R>[], [keys, all]);
  return { visible, keys, setKeys, all, widths, setWidths, move, reset: () => { setKeys(def); setWidths({}); } };
}

export function ColumnsButton<R>({ cols }: { cols: ReturnType<typeof useColumns<R>> }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const sort = useSortable(cols.move);
  // a saved column may no longer exist after an update
  const known = cols.all.map((c) => c.key);
  const ordered = [...cols.keys.filter((k) => known.includes(k)), ...known.filter((k) => !cols.keys.includes(k))];
  return (
    <>
      <Button ref={ref} size="icon" variant="ghost" title={t("a.columns")} aria-label={t("a.columns")} onClick={() => setOpen((o) => !o)}><Columns3 /></Button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} minWidth={240}>
        <div className="max-h-80 overflow-y-auto p-1">
          {ordered.map((k) => {
            const c = cols.all.find((x) => x.key === k)!;
            const on = cols.keys.includes(k);
            return (
              <div key={k} data-sort-id={k} data-sort-group="cols"
                className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2">
                <span onPointerDown={sort.start(k, "cols")} className="cursor-grab touch-none"><GripVertical className="size-3.5 text-muted" /></span>
                <Checkbox checked={on} onChange={(v) => cols.setKeys(v ? [...cols.keys, k] : cols.keys.filter((x) => x !== k))} label={c.label} />
              </div>
            );
          })}
        </div>
        <div className="border-t border-border p-1">
          <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-surface-2" onClick={cols.reset}>
            <RotateCcw className="size-3.5" />{t("a.reset")}
          </button>
        </div>
      </Popover>
    </>
  );
}

/** A table the user arranges: drag a heading to move the column, drag its edge to resize it (double-click fits the
 *  content), right-click any heading to show or hide columns. Kept per table on this computer. */
export function DataTable<R extends { id: number | string }>({ cols, layout, rows, selected, onSelect, onOpen, onMenu, sort, onSort, onDelete, rowClass, empty, maxHeight }: {
  cols: Col<R>[]; layout?: ReturnType<typeof useColumns<R>>; rows: R[]; selected?: Set<R["id"]>; onSelect?: (s: Set<R["id"]>) => void; onOpen?: (r: R) => void;
  onMenu?: (r: R, e: React.MouseEvent) => void; sort?: { key: string; desc: boolean }; onSort?: (key: string) => void; onDelete?: (ids: R["id"][]) => void;
  rowClass?: (r: R) => string | undefined; empty?: ReactNode; maxHeight?: string;
}) {
  const { t } = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  const [scroll, setScroll] = useState({ top: 0, h: 800 });
  const [rowH, setRowH] = useState(40);
  const virtual = rows.length > 150;
  useLayoutEffect(() => {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--row-h")) || 40;
    setRowH(v);
    if (wrap.current) setScroll({ top: wrap.current.scrollTop, h: wrap.current.clientHeight });
  }, [rows.length]);
  const onScroll = useCallback(() => { const w = wrap.current; if (w) setScroll({ top: w.scrollTop, h: w.clientHeight }); }, []);
  const start = virtual ? Math.max(0, Math.floor(scroll.top / rowH) - 10) : 0;
  const end = virtual ? Math.min(rows.length, Math.ceil((scroll.top + scroll.h) / rowH) + 10) : rows.length;
  const allSel = !!selected && rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someSel = !!selected && rows.some((r) => selected.has(r.id));
  const toggle = (id: R["id"]) => { if (!selected || !onSelect) return; const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); onSelect(s); };
  const key = (e: React.KeyboardEvent) => {
    if (e.target !== wrap.current) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && rows[active]) onOpen?.(rows[active]);
    else if (e.key === " " && rows[active]) { e.preventDefault(); toggle(rows[active].id); }
    else if (e.key === "Delete" && onDelete) { const ids = selected?.size ? [...selected] : rows[active] ? [rows[active].id] : []; if (ids.length) onDelete(ids); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && onSelect) { e.preventDefault(); onSelect(new Set(rows.map((r) => r.id))); }
  };
  useEffect(() => {
    if (active < 0 || !wrap.current) return;
    const el = wrap.current.querySelector<HTMLElement>(`[data-row="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const openMenu = useMenu();
  const drag = useSortable((from, to) => layout?.move(from, to));
  const [live, setLive] = useState<{ key: string; w: number } | null>(null);
  const widthOf = (k: string, d?: number) => (live?.key === k ? live.w : layout?.widths[k] ?? d);
  const resize = (key: string, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const th = (e.currentTarget as HTMLElement).closest("th")!;
    const sign = getComputedStyle(th).direction === "rtl" ? -1 : 1, zoom = uiZoom(), x0 = e.clientX, w0 = th.offsetWidth;
    let w = w0;
    const mv = (ev: PointerEvent) => { w = Math.round(Math.max(56, Math.min(640, w0 + (sign * (ev.clientX - x0)) / zoom))); setLive({ key, w }); };
    const up = () => {
      window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      setLive(null);
      if (w !== w0) layout?.setWidths((x) => ({ ...x, [key]: w }));
    };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const headMenu = layout ? (e: React.MouseEvent) => openMenu(e, [
    ...layout.all.map((c) => ({ label: c.label, icon: layout.keys.includes(c.key) ? Check : undefined,
      run: () => layout.setKeys(layout.keys.includes(c.key) ? layout.keys.filter((k) => k !== c.key) : [...layout.keys, c.key]) })),
    "sep" as const, { label: t("a.reset"), icon: RotateCcw, run: layout.reset }]) : undefined;
  if (!rows.length && empty) return <>{empty}</>;
  return (
    <div ref={wrap} tabIndex={0} onKeyDown={key} onScroll={onScroll} className="relative overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      style={{ maxHeight: maxHeight ?? "max(320px, calc(100 * var(--vh) - 290px - var(--dock-h)))" }}>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-[2]">
          <tr>
            {selected && (
              <th className="w-10 border-b border-border bg-surface-2 px-3 text-start">
                <Checkbox ariaLabel={t("a.selectAll")} checked={allSel} indeterminate={!allSel && someSel} onChange={(v) => onSelect?.(v ? new Set(rows.map((r) => r.id)) : new Set())} />
              </th>
            )}
            {cols.map((c) => (
              <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.desc ? "descending" : "ascending") : undefined} style={fixed(widthOf(c.key, c.width))}
                data-sort-id={layout ? c.key : undefined} data-sort-group={layout ? "table-cols" : undefined} onPointerDown={layout ? drag.start(c.key, "table-cols") : undefined} onContextMenu={headMenu}
                className={cn("group/th relative h-9 whitespace-nowrap border-b border-border bg-surface-2 px-3 text-xs font-medium text-muted", live && "select-none",
                c.align === "end" ? "text-end" : c.align === "center" ? "text-center" : "text-start")}>
                {c.sortable !== false && onSort ? (
                  <button type="button" data-sort-handle className="inline-flex max-w-full items-center gap-1 overflow-hidden hover:text-fg" onClick={() => onSort(c.key)}>
                    {c.head ?? c.label}
                    {sort?.key === c.key && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                  </button>
                ) : c.head ? <span title={c.label} aria-label={c.label}>{c.head}</span> : c.label}
                {layout && (
                  <span role="separator" aria-orientation="vertical" title={t("a.colResize")} onPointerDown={(e) => resize(c.key, e)} onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      let max = 56;
                      wrap.current?.querySelectorAll<HTMLElement>(`[data-cell="${c.key}"]`).forEach((el) => { max = Math.max(max, el.scrollWidth + 26); });
                      layout.setWidths((x) => ({ ...x, [c.key]: Math.min(640, max) }));
                    }} className="absolute inset-y-1 end-0 z-10 w-2 cursor-col-resize touch-none">
                    <span className={cn("absolute inset-y-0 end-0 w-[2px] rounded bg-accent transition-opacity", live?.key === c.key ? "opacity-100" : "opacity-0 group-hover/th:opacity-50")} />
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {virtual && start > 0 && <tr style={{ height: start * rowH }} />}
          {rows.slice(start, end).map((r, j) => {
            const i = start + j;
            const sel = selected?.has(r.id);
            return (
              <tr key={r.id} data-row={i} onClick={() => setActive(i)} onDoubleClick={() => onOpen?.(r)}
                onContextMenu={(e) => { setActive(i); onMenu?.(r, e); }}
                className={cn("group transition-colors duration-100", sel ? "bg-accent-soft/70" : i === active ? "bg-surface-2" : "hover:bg-surface-2/60", rowClass?.(r))}
                style={{ height: "var(--row-h)" }}>
                {selected && <td className="border-b border-border px-3"><Checkbox ariaLabel={t("a.select")} checked={!!sel} onChange={() => toggle(r.id)} /></td>}
                {cols.map((c) => (
                  <td key={c.key} style={fixed(widthOf(c.key))} className={cn("border-b border-border px-3 py-1", c.nowrap !== false && "whitespace-nowrap",
                    c.align === "end" ? "text-end" : c.align === "center" ? "text-center" : "text-start")}>
                    <div data-cell={c.key} className={cn(widthOf(c.key) !== undefined && "overflow-hidden text-ellipsis")}>{c.render ? c.render(r) : String((r as any)[c.key] ?? "")}</div>
                  </td>
                ))}
              </tr>
            );
          })}
          {virtual && end < rows.length && <tr style={{ height: (rows.length - end) * rowH }} />}
        </tbody>
      </table>
    </div>
  );
}
