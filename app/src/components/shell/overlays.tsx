import { ArrowLeft, ArrowRight, CornerDownLeft, FileText, ListTodo, Minimize2, Search, ServerCrash, Upload, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, isTauri } from "../../lib/engine";
import { errorText, useI18n, type Key } from "../../lib/i18n";
import { useNav } from "../../lib/navprefs";
import { PAGES, recordHref } from "../../lib/pages";
import { back, forward, navigate, openHref } from "../../lib/router";
import { useSession } from "../../lib/session";
import { useTheme } from "../../lib/theme";
import { topDialog, useTopLayer } from "../../lib/toplayer";
import { redoLast, undoLast } from "../../lib/undo";
import { cn, debounce } from "../../lib/utils";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Kbd } from "../ui/input";
import { useToast } from "../ui/toast";

// ----------------------------------------------------------------------------- command palette
export function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { can } = useSession();
  const [q, setQ] = useState("");
  const [recs, setRecs] = useState<any[]>([]);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const search = useMemo(() => debounce((s: string) => { if (s.trim().length > 0) api.search(s).then(setRecs).catch(() => setRecs([])); else setRecs([]); }, 160), []);
  useEffect(() => { if (open) { setQ(""); setRecs([]); setActive(0); } }, [open]);
  const pages = PAGES.filter((p) => can(p.perm) && t(p.label).toLowerCase().includes(q.toLowerCase()));
  const icons: Record<string, any> = { employees: Users, documents: FileText, tasks: ListTodo };
  const items = [
    ...pages.map((p) => ({ key: "p" + p.id, icon: p.icon, title: t(p.label), sub: "", hint: "", go: () => navigate(p.id), group: "pal.pages" as Key })),
    ...recs.map((r) => ({ key: r.kind + r.id, icon: icons[r.kind] ?? FileText, title: r.title, sub: r.sub, hint: r.hint, go: () => openHref(recordHref(r.kind, r.id)), group: "pal.records" as Key })),
  ];
  useEffect(() => { listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  const run = (i: number) => { const it = items[i]; if (it) { onClose(); it.go(); } };
  let last = "";
  return (
    <Dialog open={open} onClose={onClose} width={640} bodyClass="flex flex-col overflow-hidden p-0" className="mt-[calc(12*var(--vh))]">
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-4">
        <Search className="size-4.5 shrink-0 text-muted" />
        <input value={q} placeholder={t("pal.placeholder")} aria-label={t("sc.search")} dir="auto"
          onChange={(e) => { setQ(e.target.value); setActive(0); search(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === "Enter") { e.preventDefault(); run(active); }
          }}
          style={{ outline: "none" }} className="h-13 min-w-0 flex-1 bg-transparent text-base placeholder:text-muted" />
        <Kbd>Esc</Kbd>
      </div>
      <div ref={listRef} role="listbox" className="max-h-[calc(52*var(--vh))] overflow-y-auto p-2">
        {items.length === 0 && <div className="px-3 py-8 text-center text-sm text-muted">{t("c.noResults")}</div>}
        {items.map((it, i) => {
          const head = it.group !== last ? it.group : null;
          last = it.group;
          return (
            <div key={it.key} className="u-fade" style={{ animationDelay: `${Math.min(i, 10) * 18}ms` }}>
              {head && <div className="px-3 pb-1 pt-2.5 text-2xs font-semibold tracking-wide text-muted">{t(head)}</div>}
              <button type="button" data-i={i} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => run(i)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm transition-colors", i === active ? "bg-accent-soft text-accent-strong" : "text-fg")}>
                <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md border [&_svg]:size-4", i === active ? "border-accent/30 bg-surface" : "border-border bg-surface-2 text-muted")}><it.icon /></span>
                <span className="min-w-0 flex-1"><span className="block truncate"><bdi>{it.title}</bdi></span>
                  {it.sub && <span className="block truncate text-xs text-muted">{it.sub}</span>}</span>
                {it.hint && <span className="tabular text-xs text-muted" dir="auto">{it.hint}</span>}
                {i === active && <CornerDownLeft className="size-3.5 opacity-70" />}
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex shrink-0 items-center gap-4 border-t border-border bg-surface-2/60 px-4 py-2 text-xs text-muted">
        <span><kbd className="font-sans">↑↓</kbd> {t("pal.move")}</span><span><kbd className="font-sans">Enter</kbd> {t("a.open")}</span><span className="ms-auto" dir="ltr">Ctrl K</span>
      </div>
    </Dialog>
  );
}

// ----------------------------------------------------------------------------- shortcuts
export function Shortcuts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const rows: [string, Key][] = [["Ctrl + K", "sc.search"], ["Ctrl + L", "sc.lock"], ["?", "sc.help"], ["F11", "sc.focus"], ["Esc", "sc.close"], ["Alt + ← / →", "sc.back"],
    ["Ctrl + Z / Ctrl + Y", "sc.undo"], ["Ctrl + + / − / 0", "sc.zoom"], ["Ctrl + N", "sc.new"], ["↑ ↓ Enter Space Delete", "sc.grid"]];
  return (
    <Dialog open={open} onClose={onClose} title={t("sc.title")} width={460}>
      <div className="divide-y divide-border">
        {rows.map(([k, l]) => (
          <div key={l} className="flex items-center justify-between py-2.5 text-sm"><span>{t(l)}</span><Kbd>{k}</Kbd></div>
        ))}
      </div>
    </Dialog>
  );
}

// ----------------------------------------------------------------------------- engine stopped
export function EngineDown({ detail, onRestarted }: { detail: string; onRestarted: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const restart = async () => {
    setBusy(true);
    try {
      if (isTauri) { const { invoke } = await import("@tauri-apps/api/core"); await invoke("engine_restart"); }
      await api.info();
      onRestarted();
    } catch { /* still down */ } finally { setBusy(false); }
  };
  return (
    <div className="u-fade fixed inset-0 z-[9800] grid place-items-center bg-bg p-6">
      <div className="w-[min(calc(92*var(--vw)),520px)] text-center">
        <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-danger-soft text-danger"><ServerCrash className="size-8" /></div>
        <h1 className="font-display text-2xl font-bold">{t("err.engine.title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("err.engine.text")}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="primary" loading={busy} onClick={restart}>{t("err.engine.restart")}</Button>
          <Button onClick={() => { void navigator.clipboard.writeText(detail); setCopied(true); }}>{copied ? t("a.copied") : t("a.copy")}</Button>
        </div>
        <details className="mt-5 text-start text-xs text-muted"><summary className="cursor-default">{t("c.techDetails")}</summary>
          <pre dir="ltr" className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-3">{detail}</pre></details>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- gestures: two-finger swipe, Alt+arrows, zoom, F11, ?
export function Gestures({ onPalette, onHelp, onLock }: { onPalette: () => void; onHelp: () => void; onLock?: () => void }) {
  const nav = useNav();
  const { look, set } = useTheme();
  const { t } = useI18n();
  const toast = useToast();
  const [swipe, setSwipe] = useState<{ dir: "back" | "fwd"; p: number } | null>(null);
  const [zoomPill, setZoomPill] = useState<number | null>(null);
  const acc = useRef(0);
  const idle = useRef(0);
  const zt = useRef(0);
  const rtl = document.documentElement.dir === "rtl";
  useEffect(() => {
    const showZoom = (z: number) => { setZoomPill(z); clearTimeout(zt.current); zt.current = window.setTimeout(() => setZoomPill(null), 1100); };
    const key = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      const typing = tgt.closest("input, textarea, [contenteditable]");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); onPalette(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l" && onLock) { e.preventDefault(); onLock(); return; }
      if (e.key === "F11") { e.preventDefault(); nav.setFocus(!nav.focus); return; }
      if (e.key === "Escape") { if (nav.arranging) nav.setArranging(false); else if (nav.focus && !document.querySelector("dialog[open]")) nav.setFocus(false); }
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); if (topDialog()) return; const isBack = (e.key === "ArrowLeft") !== rtl; if (isBack) back(); else forward(); return; }
      // in a text field Ctrl+Z stays the field's own; elsewhere it brings back what was deleted
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === "z" || k === "y") && !typing && !topDialog()) {
        e.preventDefault();
        const redo = k === "y" || e.shiftKey;
        void (redo ? redoLast() : undoLast()).then((ok) => { if (ok) toast.success(t(redo ? "c.redone" : "c.restored")); }).catch((er) => toast.error(errorText(t, er)));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+" || e.key === "-" || e.key === "0")) {
        e.preventDefault();
        const z = e.key === "0" ? 100 : Math.max(80, Math.min(140, look.zoom + (e.key === "-" ? -10 : 10)));
        set({ zoom: z });
        showZoom(z);
        return;
      }
      if (!typing && e.key === "?" && !document.querySelector("dialog[open]")) { e.preventDefault(); onHelp(); }
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const z = Math.max(80, Math.min(140, look.zoom + (e.deltaY < 0 ? 10 : -10)));
        set({ zoom: z }); showZoom(z);
        return;
      }
      if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5 || topDialog()) return; // never leave a half-filled form
      if ((e.target as HTMLElement).closest(".overflow-auto, .overflow-x-auto")) {
        const el = (e.target as HTMLElement).closest(".overflow-auto, .overflow-x-auto") as HTMLElement;
        if (el.scrollWidth > el.clientWidth + 1) return;
      }
      acc.current += e.deltaX;
      const p = Math.min(1, Math.abs(acc.current) / 220);
      const isBack = (acc.current < 0) !== rtl;
      setSwipe({ dir: isBack ? "back" : "fwd", p });
      clearTimeout(idle.current);
      if (p >= 1) {
        acc.current = 0;
        setSwipe(null);
        if (isBack) back(); else forward();
        return;
      }
      idle.current = window.setTimeout(() => { acc.current = 0; setSwipe(null); }, 220);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("wheel", wheel, { passive: false });
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("wheel", wheel); };
  }, [nav, look.zoom, set, onPalette, onHelp, onLock, rtl, toast, t]);
  return (
    <>
      {swipe && (
        <div className={cn("pointer-events-none fixed top-1/2 z-[9000] -translate-y-1/2", (swipe.dir === "back") !== rtl ? "left-3" : "right-3")}
          style={{ opacity: 0.3 + swipe.p * 0.7, translate: `${((swipe.dir === "back") !== rtl ? -1 : 1) * (1 - swipe.p) * 40}px 0` }}>
          <div className="u-ring-fill grid size-12 place-items-center rounded-full p-[3px]" style={{ ["--p" as any]: swipe.p * 100 }}>
            <div className="grid size-full place-items-center rounded-full bg-surface shadow-xl">
              {(swipe.dir === "back") !== rtl ? <ArrowLeft className="size-5" /> : <ArrowRight className="size-5" />}
            </div>
          </div>
        </div>
      )}
      {zoomPill !== null && (
        <div className="pointer-events-none fixed inset-0 z-[9000] grid place-items-center">
          <div className="u-pop rounded-full bg-black/75 px-5 py-2 text-base font-semibold tabular text-white" dir="ltr">{zoomPill} %</div>
        </div>
      )}
      {nav.focus && <FocusExit />}
    </>
  );
}

function FocusExit() {
  const { t } = useI18n();
  const nav = useNav();
  return (
    <button type="button" onClick={() => nav.setFocus(false)}
      className="u-pop u-press fixed end-4 top-11 z-50 flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-1.5 text-xs text-muted shadow-lg backdrop-blur hover:text-fg">
      <Minimize2 className="size-3.5" />{t("focus.exit")}
    </button>
  );
}

// ----------------------------------------------------------------------------- whole-page drop zone
export function DropOverlay({ show }: { show: boolean }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  useTopLayer(box, show, show); // over the open form that receives the files
  if (!show) return null;
  return (
    <div ref={box} popover="manual" className="u-layer u-fade pointer-events-none fixed inset-0 z-[9300] h-auto w-auto place-items-center bg-accent/10 backdrop-blur-[1px] [&:popover-open]:grid">
      <div className="u-pop flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-surface/95 px-12 py-10 shadow-2xl">
        <Upload className="size-9 text-accent" />
        <div className="text-base font-semibold">{t("c.dropFiles")}</div>
      </div>
    </div>
  );
}
