import { ClipboardPaste, Copy, Scissors, TextSelect, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../lib/i18n";
import { topDialog } from "../../lib/toplayer";
import { cn, uiZoom } from "../../lib/utils";

export type MenuItem = { label: string; icon?: LucideIcon; shortcut?: string; danger?: boolean; disabled?: boolean; run: () => void } | "sep";
type Open = (e: { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }, items: MenuItem[]) => void;
const C = createContext<Open>(null!);

export function MenuProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const [st, setSt] = useState<{ x: number; y: number; items: MenuItem[]; host: HTMLElement } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  const open: Open = useCallback((e, items) => {
    e.preventDefault?.();
    e.stopPropagation?.();
    const zoom = uiZoom();
    setActive(-1);
    // everything outside an open dialog is inert, so the menu opens inside it
    setSt({ x: e.clientX / zoom, y: e.clientY / zoom, items, host: topDialog() ?? document.body });
  }, []);
  // the browser menu never appears; text fields get a custom edit menu
  useEffect(() => {
    const on = (e: MouseEvent) => {
      e.preventDefault();
      const el = e.target as HTMLElement;
      const field = el.closest("input, textarea") as HTMLInputElement | null;
      const sel = window.getSelection()?.toString();
      if (!field && !sel) return;
      const ar = lang === "ar";
      const items: MenuItem[] = [];
      if (field && !field.readOnly) items.push({ label: ar ? "قص" : "Cut", icon: Scissors, shortcut: "Ctrl+X", run: () => { field.focus(); document.execCommand("cut"); } });
      items.push({ label: ar ? "نسخ" : "Copy", icon: Copy, shortcut: "Ctrl+C", run: () => { const s = field ? field.value.substring(field.selectionStart ?? 0, field.selectionEnd ?? 0) : sel; if (s) void navigator.clipboard.writeText(s); } });
      if (field && !field.readOnly) items.push({ label: ar ? "لصق" : "Paste", icon: ClipboardPaste, shortcut: "Ctrl+V", run: async () => {
        field.focus();
        try { const txt = await navigator.clipboard.readText(); document.execCommand("insertText", false, txt); } catch { /* clipboard refused */ }
      } });
      if (field) items.push("sep", { label: ar ? "تحديد الكل" : "Select all", icon: TextSelect, shortcut: "Ctrl+A", run: () => { field.focus(); field.select(); } });
      open(e, items);
    };
    document.addEventListener("contextmenu", on);
    return () => document.removeEventListener("contextmenu", on);
  }, [lang, open]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!st || !m) return;
    const zoom = uiZoom();
    const W = window.innerWidth / zoom, H = window.innerHeight / zoom;
    const rtl = document.documentElement.dir === "rtl";
    let x = rtl ? st.x - m.offsetWidth : st.x;
    if (x < 4) x = st.x;
    if (x + m.offsetWidth > W - 4) x = W - m.offsetWidth - 4;
    let y = st.y;
    if (y + m.offsetHeight > H - 4) y = st.y - m.offsetHeight >= 4 ? st.y - m.offsetHeight : Math.max(4, H - m.offsetHeight - 4);
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    m.style.transformOrigin = `${st.x - x}px ${st.y - y}px`;
    m.focus();
  }, [st]);
  useEffect(() => {
    if (!st) return;
    const close = (e: Event) => { if (e.type !== "blur" && e.target instanceof Node && ref.current?.contains(e.target)) return; setSt(null); };
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => { window.removeEventListener("pointerdown", close, true); window.removeEventListener("blur", close);
      window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true); };
  }, [st]);
  const enabled = st ? st.items.map((x, i) => (x !== "sep" && !x.disabled ? i : -1)).filter((i) => i >= 0) : [];
  const key = (e: React.KeyboardEvent) => {
    if (!st) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setSt(null); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const pos = enabled.indexOf(active);
      const n = e.key === "ArrowDown" ? enabled[(pos + 1) % enabled.length] : enabled[(pos - 1 + enabled.length) % enabled.length];
      setActive(n ?? -1);
      ref.current?.children[n ?? 0]?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter" && active >= 0) { const it = st.items[active]; if (it !== "sep") { setSt(null); it.run(); } }
  };
  return (
    <C.Provider value={open}>
      {children}
      {st && createPortal(
        <div ref={ref} role="menu" tabIndex={-1} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}
          className="u-menu fixed z-[9500] max-h-[min(calc(100*var(--vh)-16px),460px)] min-w-[210px] overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-border bg-surface/95 p-1 text-sm shadow-2xl outline-none backdrop-blur-md">
          {st.items.map((it, i) => it === "sep" ? <div key={i} className="mx-2 my-1 border-t border-border" /> : (
            <button key={i} type="button" role="menuitem" disabled={it.disabled} onMouseEnter={() => setActive(i)}
              onClick={() => { setSt(null); it.run(); }}
              style={{ animationDelay: `${Math.min(i, 10) * 18}ms` }}
              className={cn("u-menu-item flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-start transition-colors disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
                active === i && "bg-surface-2", it.danger ? "text-danger" : "text-fg")}>
              {it.icon ? <it.icon className={it.danger ? "" : "text-muted"} /> : <span className="size-4" />}
              <span className="flex-1 truncate">{it.label}</span>
              {it.shortcut && <kbd dir="ltr" className="font-sans text-2xs text-muted">{it.shortcut}</kbd>}
            </button>
          ))}
        </div>, st.host)}
    </C.Provider>
  );
}
export const useMenu = () => useContext(C);
