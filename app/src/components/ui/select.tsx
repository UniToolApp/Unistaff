import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../lib/i18n";
import { cn, uiZoom } from "../../lib/utils";

export interface Opt { value: string; label: string; hint?: string; sub?: string; group?: string }

/** Fixed-position popover anchored to an element; follows it while the page scrolls, and closes on outside click, Esc,
 *  resize, or when the element scrolls out of sight. */
export function usePopover(anchor: RefObject<HTMLElement | null>, open: boolean, onClose: () => void, minWidth = 0) {
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const replace = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    if (!open || !anchor.current) { setPos(null); return; }
    const place = () => {
      if (!anchor.current) return;
      const zoom = uiZoom();
      const r = anchor.current!.getBoundingClientRect();
      const H = window.innerHeight / zoom, W = window.innerWidth / zoom;
      const width = Math.max(r.width / zoom, minWidth);
      const ph = pop.current?.offsetHeight ?? 280;
      const below = r.bottom / zoom + 4;
      const up = below + ph > H - 8 && r.top / zoom - ph - 4 > 8;
      const rtl = document.documentElement.dir === "rtl";
      let left = rtl ? r.right / zoom - width : r.left / zoom;
      left = Math.max(6, Math.min(W - width - 6, left));
      let top = up ? r.top / zoom - ph - 4 : below;
      // Inside a modal <dialog> the popover is rendered in the dialog (outside it would be inert);
      // a transformed dialog becomes the containing block of fixed children, so offset by its box.
      const dlg = anchor.current!.closest("dialog");
      if (dlg && getComputedStyle(dlg).transform !== "none") {
        const d = dlg.getBoundingClientRect();
        left -= d.left / zoom; top -= d.top / zoom;
      }
      setPos({ left, top, width, up });
    };
    replace.current = place;
    place();
    const raf = requestAnimationFrame(place);
    // results that arrive later change the height: stay attached to the field
    const ro = new ResizeObserver(place);
    if (pop.current) ro.observe(pop.current);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [open, anchor, minWidth]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (pop.current?.contains(e.target as Node) || anchor.current?.contains(e.target as Node)) return;
      onClose();
    };
    const scroll = (e: Event) => {
      const a = anchor.current, box = e.target as Node;
      if (!a || !box.contains(a)) return; // another area scrolled (or the list itself)
      const r = a.getBoundingClientRect();
      const view = box instanceof Element ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      if (r.bottom < view.top || r.top > view.bottom) onClose(); else replace.current();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", scroll, true);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("resize", onClose); window.removeEventListener("scroll", scroll, true); };
  }, [open, onClose, anchor]);
  return { pop, pos };
}

export function Popover({ anchor, open, onClose, children, minWidth, className }: { anchor: RefObject<HTMLElement | null>; open: boolean; onClose: () => void; children: ReactNode; minWidth?: number; className?: string }) {
  const { pop, pos } = usePopover(anchor, open, onClose, minWidth);
  if (!open) return null;
  return createPortal(
    <div ref={pop} className={cn("fixed z-[9400] overflow-hidden rounded-lg border border-border bg-surface shadow-lg", className)}
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: pos?.width, transformOrigin: pos?.up ? "bottom" : "top" }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); anchor.current?.focus(); } }}>
      {children}
    </div>, anchor.current?.closest("dialog") ?? document.body);
}

export function Select({ value, onChange, options, placeholder, invalid, disabled, clearable, search, onSearch, allowOther, className, size = "md", renderValue, minWidth }: {
  value: string | null | undefined; onChange: (v: string | null) => void; options: Opt[]; placeholder?: string; invalid?: boolean; disabled?: boolean;
  clearable?: boolean; search?: boolean; onSearch?: (q: string) => void; allowOther?: "number" | "text"; className?: string; size?: "sm" | "md";
  renderValue?: (o: Opt | undefined) => ReactNode; minWidth?: number;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [other, setOther] = useState("");
  const btn = useRef<HTMLButtonElement>(null);
  const typed = useRef({ s: "", t: 0 });
  const list = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? (value ? { value, label: value } : undefined);
  const filtered = useMemo(() => {
    if (!search || onSearch || !q) return options;
    const s = q.toLowerCase();
    return options.filter((o) => (o.label + " " + (o.hint ?? "") + " " + (o.sub ?? "")).toLowerCase().includes(s));
  }, [options, q, search, onSearch]);
  useEffect(() => { if (open) { setActive(Math.max(0, filtered.findIndex((o) => o.value === value))); setQ(""); onSearch?.(""); } }, [open]); // eslint-disable-line
  useEffect(() => { list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  const choose = (v: string | null) => { onChange(v); setOpen(false); btn.current?.focus(); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); else setActive((a) => Math.min(filtered.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (open && !search && (e.key === "Home" || e.key === "End")) { e.preventDefault(); setActive(e.key === "Home" ? 0 : filtered.length - 1); }
    else if (e.key === " " && open && !search && filtered[active]) { e.preventDefault(); choose(filtered[active].value); }
    else if (e.key.length === 1 && !search && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ") {
      // typing jumps to the first option that starts with it
      const now = Date.now();
      typed.current = { s: (now - typed.current.t < 700 ? typed.current.s : "") + e.key.toLowerCase(), t: now };
      const i = filtered.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.s));
      if (i >= 0) { if (open) setActive(i); else onChange(filtered[i].value); }
    }
    else if (e.key === "Enter" && open && filtered[active]) { e.preventDefault(); choose(filtered[active].value); }
    else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  let lastGroup: string | undefined;
  return (
    <>
      <button ref={btn} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-invalid={invalid || undefined}
        onClick={() => setOpen((o) => !o)} onKeyDown={key}
        className={cn("inline-flex w-full items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-start text-fg transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50",
          "aria-[invalid=true]:border-danger",
          size === "sm" ? "h-8 text-sm" : "h-9 text-sm", open && "border-accent ring-2 ring-ring/30", className)}>
        <span className={cn("min-w-0 flex-1 truncate", !current && "text-muted")}>
          {renderValue ? renderValue(current) : current ? <>{current.label}{current.hint && <span className="ms-2 text-xs text-muted">{current.hint}</span>}</> : placeholder ?? "—"}
        </span>
        {clearable && value && !disabled && (
          <span role="button" aria-label={t("a.clear")} className="text-muted hover:text-fg [&_svg]:size-3.5" onClick={(e) => { e.stopPropagation(); onChange(null); }}><X /></span>
        )}
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} />
      </button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} minWidth={minWidth ?? 220}>
        {search && (
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-muted" />
            <input autoFocus value={q} onKeyDown={key} placeholder={t("a.search")}
              onChange={(e) => { setQ(e.target.value); setActive(0); onSearch?.(e.target.value); }}
              className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </div>
        )}
        <div ref={list} role="listbox" className="max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 && <div className="px-3 py-3 text-center text-xs text-muted">{t("c.noResults")}</div>}
          {filtered.map((o, i) => {
            const head = o.group && o.group !== lastGroup ? o.group : null;
            lastGroup = o.group;
            return (
              <div key={o.value}>
                {head && <div className="px-2.5 pb-1 pt-2 text-2xs font-semibold text-muted">{head}</div>}
                <button type="button" data-i={i} role="option" aria-selected={o.value === value} onMouseEnter={() => setActive(i)} onClick={() => choose(o.value)}
                  className={cn("flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-sm", i === active && "bg-surface-2", o.value === value && "font-semibold text-accent-strong")}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{o.label}</span>
                    {o.sub && <span className="block truncate text-2xs text-muted">{o.sub}</span>}
                  </span>
                  {o.hint && <span className="shrink-0 text-2xs text-muted" dir="auto">{o.hint}</span>}
                  {o.value === value && <Check className="size-3.5 shrink-0" />}
                </button>
              </div>
            );
          })}
        </div>
        {allowOther && (
          <div className="flex items-center gap-2 border-t border-border p-2">
            <input value={other} onChange={(e) => setOther(e.target.value)} type={allowOther} placeholder={t("c.other")}
              onKeyDown={(e) => { if (e.key === "Enter" && other) choose(other); }}
              className="h-8 min-w-0 flex-1 rounded-md border border-border-strong/80 bg-surface px-2 text-sm outline-none focus:border-accent" />
            <button type="button" className="u-press h-8 rounded-md bg-accent-soft px-3 text-xs font-medium text-accent-strong" onClick={() => other && choose(other)}>{t("a.apply")}</button>
          </div>
        )}
      </Popover>
    </>
  );
}
