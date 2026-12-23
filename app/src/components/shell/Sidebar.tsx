import { CircleArrowDown, Eye, EyeOff, Lock, Moon, Pin, Search, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { offsetWithin, useFlip, useLongPress, useSortable } from "../../lib/arrange";
import { useI18n, type Key } from "../../lib/i18n";
import { useNav, type NavPosition } from "../../lib/navprefs";
import { GROUPS, KIND_PAGE, PAGES, type Group, type PageDef } from "../../lib/pages";
import { navigate } from "../../lib/router";
import { useSession } from "../../lib/session";
import { useLock } from "../../lib/lock";
import { useTheme } from "../../lib/theme";
import { isTauri } from "../../lib/engine";
import { cn, reducedMotion, uiZoom } from "../../lib/utils";
import { Kbd } from "../ui/input";
import { WindowControls } from "./window";

interface Item { key: string; page: PageDef | null; href: string; label: string; icon: PageDef["icon"]; group: Group | "pinned"; badge?: number; pinned?: boolean }
interface NavProps { active: string; badges: Record<string, number>; version: string; update: boolean; onSearch: () => void }

function useGroups(badges: Record<string, number>) {
  const { prefs, pinned, arranging } = useNav();
  const { can } = useSession();
  const { t, tk } = useI18n();
  return useMemo(() => {
    const out: { group: Group | "pinned"; items: Item[] }[] = [];
    for (const g of GROUPS) {
      const items = prefs.order[g]
        .map((id) => PAGES.find((p) => p.id === id)!)
        .filter((p) => p && can(p.perm) && (arranging || !prefs.hidden.includes(p.id)))
        .map((p) => ({ key: p.id, page: p, href: `#/${p.id}`, label: t(p.label), icon: p.icon, group: g, badge: badges[p.id] }));
      if (items.length) out.push({ group: g, items });
    }
    if (prefs.pinLast && pinned && can(pinned.kind === "employees" ? "hr" : null)) {
      const page = KIND_PAGE[pinned.kind] ?? pinned.kind;
      out.push({ group: "pinned", items: [{ key: "pinned", page: null, href: `#/${page}/${pinned.id}`, label: pinned.title || tk(pinned.kind), icon: Pin, group: "pinned", pinned: true }] });
    }
    return out;
  }, [prefs, pinned, can, t, tk, badges, arranging]);
}

function BadgeCount({ n, corner }: { n?: number; corner?: boolean }) {
  if (!n) return null;
  return (
    <span key={n} className={cn("u-badge-pulse grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#f0b45a] px-1 text-[10.5px] font-bold tabular leading-none text-black",
      corner && "absolute -top-1.5 -end-2 h-4 min-w-4 text-[9.5px]")}>{n > 99 ? "99+" : n}</span>
  );
}

/** Shared item behaviour: link, long-press to arrange, drag to reorder, hide toggle. */
function useItem(item: Item, isActive: boolean) {
  const nav = useNav();
  const lp = useLongPress(() => nav.setArranging(true));
  const [, force] = useState(0);
  const sort = useSortable((from, to) => { nav.moveItem(item.group as Group, from, to); force((x) => x + 1); });
  const props = {
    href: item.href,
    "aria-current": isActive ? ("page" as const) : undefined,
    "data-flip": item.key,
    "data-sort-id": item.key,
    "data-sort-group": nav.arranging && !item.pinned ? `nav-${item.group}` : undefined,
    onClick: (e: React.MouseEvent) => {
      if (lp.consumed() || nav.arranging) { e.preventDefault(); return; }
    },
    draggable: false,
    ...(item.pinned ? {} : {
      ...lp.handlers,
      onPointerDown: (e: React.PointerEvent) => { if (nav.arranging) sort.start(item.key, `nav-${item.group}`)(e); else lp.handlers.onPointerDown(e); },
    }),
  };
  const hidden = nav.prefs.hidden.includes(item.key);
  return { props, ring: lp.ring, arranging: nav.arranging, hidden, toggleHidden: () => nav.toggleHidden(item.key), locked: !!item.page?.locked };
}

function Ring({ refEl }: { refEl: React.MutableRefObject<HTMLElement | null> }) {
  return (
    <span ref={(el) => { refEl.current = el; }} aria-hidden className="u-ring-fill pointer-events-none absolute -inset-[3px] rounded-[9px] opacity-0 transition-opacity"
      style={{ padding: 2, mask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)", maskComposite: "exclude" }} />
  );
}

function HideToggle({ hidden, onClick, locked }: { hidden: boolean; onClick: () => void; locked: boolean }) {
  const { t } = useI18n();
  if (locked) return null;
  return (
    <span role="button" aria-label={t("arrange.hide")} title={t("arrange.hide")} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      className="u-pop absolute -top-2 -start-2 z-10 grid size-[18px] place-items-center rounded-full bg-white text-black shadow [&_svg]:size-3">
      {hidden ? <EyeOff /> : <Eye />}
    </span>
  );
}

/** Buttons of the bar itself: visible on a dark, a light and a coloured bar. */
const BAR_BTN = "u-press grid size-9 shrink-0 place-items-center rounded-md text-sidebar-fg hover:bg-sidebar-2 hover:text-sidebar-strong [&_svg]:size-[18px]";

function ThemeToggle({ className }: { className?: string }) {
  const { dark, set } = useTheme();
  const { t } = useI18n();
  return (
    <button type="button" aria-label={t("theme.toggle")} title={t("theme.toggle")} onClick={() => set({ theme: dark ? "light" : "dark" })}
      className={cn(BAR_BTN, className)}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

function LockButton({ className }: { className?: string }) {
  const { pin } = useSession();
  const lock = useLock();
  const { t } = useI18n();
  if (!pin) return null;
  return (
    <button aria-label={t("lock.now")} title={`${t("lock.now")} (Ctrl+L)`} onClick={() => void lock()}
      className={cn(BAR_BTN, className)}>
      <Lock />
    </button>
  );
}

function ArrangeDone() {
  const nav = useNav();
  const { t } = useI18n();
  if (!nav.arranging) return null;
  return (
    <button onClick={() => nav.setArranging(false)} className="u-pop u-press rounded-md bg-accent-on-dark px-3 py-1 text-[12.5px] font-semibold text-black">{t("arrange.done")}</button>
  );
}

// ----------------------------------------------------------------------------- top bar
function TopItem({ item, isActive, iconOnly, i, mode }: { item: Item; isActive: boolean; iconOnly: boolean; i: number; mode: "row" | "stack" | "stack-tight" }) {
  const it = useItem(item, isActive);
  const stacked = mode !== "row" && !iconOnly;
  return (
    <a {...it.props} title={iconOnly || mode === "stack-tight" ? item.label : undefined} aria-label={item.label}
      className={cn("relative z-[1] flex shrink-0 items-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent-on-dark",
        stacked ? cn("flex-col justify-center gap-0.5 py-1 text-[10.5px] leading-tight", mode === "stack" ? "px-1.5" : "px-1") : "gap-2 px-2.5 py-1.5 text-[12.5px]",
        isActive ? "font-semibold text-sidebar-strong" : "text-sidebar-fg hover:text-sidebar-strong", it.arranging && (i % 2 ? "u-jiggle-b" : "u-jiggle"), it.hidden && "opacity-40")}>
      <Ring refEl={it.ring} />
      <span className="relative shrink-0"><item.icon className={cn("size-4 transition-colors", item.pinned ? "text-[var(--bar-pin)]" : isActive ? "text-accent-on-dark" : "text-sidebar-muted")} />
        {(iconOnly || stacked) && <BadgeCount n={item.badge} corner />}</span>
      {!iconOnly && <span className={cn("u-nav-label truncate", stacked ? (mode === "stack" ? "max-w-[92px]" : "max-w-[64px]") : "max-w-[160px]")}>{item.label}</span>}
      {!iconOnly && !stacked && <BadgeCount n={item.badge} />}
      {it.arranging && <HideToggle hidden={it.hidden} onClick={it.toggleHidden} locked={it.locked || !!item.pinned} />}
    </a>
  );
}

export function TopBar({ active, badges, update, onSearch, mini }: NavProps & { mini: boolean }) {
  const { t } = useI18n();
  const groups = useGroups(badges);
  const navRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const first = useRef(true);
  const [level, setLevel] = useState(0);
  const order = groups.map((g) => g.items.map((i) => i.key).join(",")).join("|");
  useFlip(navRef, null, order);

  useLayoutEffect(() => {
    const el = navRef.current;
    if (el && level < 5 && el.scrollWidth > el.clientWidth + 1) setLevel(level + 1);
  });
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    let last = el.clientWidth;
    const ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - last) < 2) return; last = el.clientWidth; setLevel(0); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setLevel(0); }, [order, mini]);

  useLayoutEffect(() => {
    const place = () => {
      const box = navRef.current;
      const el = box?.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!box || !el) return setPill(null);
      const o = offsetWithin(el, box);
      setPill({ left: o.x, width: o.w });
    };
    place();
    let tm = 0;
    void (document.fonts?.ready ?? Promise.resolve()).then(() => { tm = window.setTimeout(() => { first.current = false; }, 120); });
    const ro = new ResizeObserver(place);
    if (navRef.current) ro.observe(navRef.current);
    void document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => { clearTimeout(tm); ro.disconnect(); window.removeEventListener("resize", place); };
  }, [active, mini, order, level]);

  // Every section shows its name. When the window is too narrow the names are shortened, then only the
  // current page keeps its name, and at last only icons are left (hover shows the name).
  // level 0: icon and name side by side; 1: name under the icon; 2: shorter names; 3: only the current page named; 4: icons.
  const iconsOnly = (isActive: boolean, _group: string) => mini || level >= 4 || (level >= 3 && !isActive);
  const mode = level === 0 ? "row" : level === 1 ? "stack" : level === 2 ? "stack-tight" : "row";
  const activeKey = (it: Item) => (it.pinned ? false : it.key === active);

  // window buttons on the physical right: first child in RTL, last in LTR
  const rtl = document.documentElement.dir === "rtl";
  const controls = <WindowControls height={56} light={document.documentElement.dataset.navtone === "light"} />;
  return (
    <header ref={headerRef} data-tauri-drag-region style={{ viewTransitionName: "nav-top", borderBottom: "1px solid var(--sidebar-line)" }}
      className="chrome relative z-50 flex h-14 shrink-0 select-none items-center gap-3 bg-sidebar text-sidebar-fg">
      {rtl && controls}
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-3 pe-2 ps-4">
        <a href="#/dashboard" className="shrink-0 font-kufi text-[18px] font-bold text-sidebar-strong" dir="ltr">UniStaff</a>
        <div ref={navRef} data-tauri-drag-region className="relative flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden px-1 py-1.5">
          {pill && (
            <span aria-hidden className="pointer-events-none absolute inset-y-1 rounded-md bg-sidebar-2"
              style={{ left: pill.left, width: pill.width, transition: first.current ? "none" : "left 320ms var(--ease-out), width 320ms var(--ease-out)" }}>
              <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-accent-on-dark" />
            </span>
          )}
          {groups.map((g, gi) => (
            <div key={g.group} className="flex shrink-0 items-center gap-0.5">
              {gi > 0 && <span className={cn("h-5 w-px bg-[var(--bar-rule)]", level >= 1 ? "mx-0.5" : "mx-1.5")} />}
              {g.items.map((it, i) => <TopItem key={it.key} item={it} i={i} isActive={activeKey(it)} iconOnly={iconsOnly(activeKey(it), g.group)} mode={mode} />)}
            </div>
          ))}
        </div>
        <ArrangeDone />
        {update && (
          <button title={t("upd.icon")} aria-label={t("upd.icon")} onClick={() => navigate("updates")}
            className={cn(BAR_BTN, "u-pop text-accent-on-dark")}><CircleArrowDown /></button>
        )}
        <button title={`${t("sc.search")} (Ctrl+K)`} aria-label={t("sc.search")} onClick={onSearch}
          className={BAR_BTN}><Search /></button>
        <LockButton />
        <ThemeToggle />
      </div>
      {!rtl && controls}
    </header>
  );
}

// ----------------------------------------------------------------------------- side bar
function SideItem({ item, isActive, iconOnly, i }: { item: Item; isActive: boolean; iconOnly: boolean; i: number }) {
  const it = useItem(item, isActive);
  return (
    <a {...it.props} title={iconOnly ? item.label : undefined} aria-label={item.label}
      className={cn("relative z-[1] flex items-center gap-3 rounded-md text-[13.5px] transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent-on-dark",
        iconOnly ? "mx-auto size-10 justify-center" : "h-9 px-3",
        isActive ? "font-semibold text-sidebar-strong" : "text-sidebar-fg hover:text-sidebar-strong", it.arranging && (i % 2 ? "u-jiggle-b" : "u-jiggle"), it.hidden && "opacity-40")}>
      <Ring refEl={it.ring} />
      {item.pinned ? <Pin className="size-4 shrink-0 text-[var(--bar-pin)]" /> : <item.icon className={cn("size-[18px] shrink-0", isActive ? "text-accent-on-dark" : "text-sidebar-muted")} />}
      {!iconOnly && <span className="u-nav-label min-w-0 flex-1 truncate">{item.label}</span>}
      {!iconOnly && (
        item.badge ? <BadgeCount n={item.badge} /> :
          <span className={cn("size-[11px] shrink-0 rounded-full border-2 transition-all duration-300", isActive ? "scale-110 border-accent-on-dark bg-accent-on-dark" : "border-sidebar-muted/50")} />
      )}
      {iconOnly && <BadgeCount n={item.badge} corner />}
      {it.arranging && <HideToggle hidden={it.hidden} onClick={it.toggleHidden} locked={it.locked || !!item.pinned} />}
    </a>
  );
}

export function VerticalBar({ active, badges, version, update, onSearch, position }: NavProps & { position: NavPosition }) {
  const { t } = useI18n();
  const nav = useNav();
  const groups = useGroups(badges);
  const iconOnly = nav.prefs.size === "icons" || nav.prefs.width < 150;
  const width = iconOnly ? 68 : nav.prefs.width;
  const box = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  const first = useRef(true);
  const [dragW, setDragW] = useState<number | null>(null);
  const order = groups.map((g) => g.items.map((i) => i.key).join(",")).join("|");
  useFlip(box, null, order);
  useLayoutEffect(() => {
    const place = () => {
      const b = box.current;
      const el = b?.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!b || !el) return setPill(null);
      const o = offsetWithin(el, b);
      setPill({ top: o.y, height: o.h });
    };
    place();
    let tm = 0;
    void (document.fonts?.ready ?? Promise.resolve()).then(() => { tm = window.setTimeout(() => { first.current = false; }, 120); });
    const ro = new ResizeObserver(place);
    if (box.current) ro.observe(box.current);
    return () => { clearTimeout(tm); ro.disconnect(); };
  }, [active, order, iconOnly, width]);
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const zoom = uiZoom();
    const x0 = e.clientX / zoom, w0 = width;
    const rtl = document.documentElement.dir === "rtl";
    const sign = (position === "start") !== rtl ? 1 : -1; // bar on the left grows to the right
    const move = (ev: PointerEvent) => setDragW(Math.max(68, Math.min(340, w0 + sign * (ev.clientX / zoom - x0))));
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const w = Math.max(68, Math.min(340, w0 + sign * (ev.clientX / zoom - x0)));
      setDragW(null);
      if (w < 150) nav.set({ size: "icons" }, false);
      else nav.set({ size: "full", width: Math.max(200, w) }, false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const w = dragW ?? width;
  const narrow = dragW !== null ? dragW < 150 : iconOnly;
  return (
    <aside style={{ width: w, viewTransitionName: `nav-${position}`, borderInlineEnd: position === "start" ? "1px solid var(--sidebar-line)" : undefined,
      borderInlineStart: position === "end" ? "1px solid var(--sidebar-line)" : undefined }}
      className={cn("chrome relative z-40 flex h-full shrink-0 flex-col bg-sidebar text-sidebar-fg", dragW === null && "transition-[width] duration-300 ease-[var(--ease-out)]")}>
      <div className={cn("shrink-0 pb-3 pt-4", narrow ? "px-2 text-center" : "px-4")}>
        {narrow ? <div className="font-kufi text-[15px] font-bold text-sidebar-strong" dir="ltr">U</div> : (
          <div className="u-nav-label">
            <div className="font-kufi text-[19px] font-bold leading-tight text-sidebar-strong">UniStaff</div>
            <div className="mt-0.5 truncate text-[11.5px] text-sidebar-muted">{t("app.tagline")}</div>
          </div>
        )}
        <button onClick={onSearch} title={narrow ? t("sc.search") : undefined} aria-label={t("sc.search")}
          className={cn("u-press mt-3 flex items-center gap-2 rounded-md bg-sidebar-2 text-[12.5px] text-sidebar-muted hover:text-sidebar-fg",
            narrow ? "mx-auto size-10 justify-center" : "h-9 w-full px-3")}>
          <Search className="size-4 shrink-0" />
          {!narrow && <><span className="flex-1 text-start">{t("a.search")}</span><Kbd className="border-[var(--bar-rule)] bg-transparent text-sidebar-muted">Ctrl K</Kbd></>}
        </button>
      </div>
      <div className="on-bar min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3">
        <div ref={box} className="relative">
          {pill && (
            <span aria-hidden className={cn("pointer-events-none absolute rounded-md bg-sidebar-2", narrow ? "inset-x-1.5" : "inset-x-0")}
              style={{ top: pill.top, height: pill.height, transition: first.current ? "none" : "top 320ms var(--ease-out), height 320ms var(--ease-out)" }}>
              <span className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-accent-on-dark" />
            </span>
          )}
          {groups.map((g) => (
            <div key={g.group} className="mb-2">
              {!narrow ? <div className="u-nav-label px-3 pb-1 pt-2 text-[11px] font-semibold text-sidebar-muted">{t(`group.${g.group}` as Key)}</div>
                : <div className="mx-3 my-2 h-px bg-[var(--bar-rule)]" />}
              <div className="flex flex-col gap-0.5">
                {g.items.map((it, i) => <SideItem key={it.key} item={it} i={i} isActive={!it.pinned && it.key === active} iconOnly={narrow} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={cn("flex shrink-0 items-center gap-1 border-t border-[var(--bar-rule)] py-2", narrow ? "flex-col px-1" : "px-3")}>
        <ThemeToggle />
        <LockButton />
        {update && <button type="button" title={t("upd.icon")} aria-label={t("upd.icon")} onClick={() => navigate("updates")} className={cn(BAR_BTN, "u-pop text-accent-on-dark")}><CircleArrowDown /></button>}
        <ArrangeDone />
        {!narrow && <span className="ms-auto text-[11px] text-sidebar-muted" dir="ltr">v{version}</span>}
      </div>
      <div onPointerDown={startResize} aria-hidden className={cn("absolute inset-y-0 z-10 w-1.5 cursor-ew-resize hover:bg-accent/40",
        position === "start" ? "-end-0.5" : "-start-0.5")} />
    </aside>
  );
}

// ----------------------------------------------------------------------------- dock
const MAX = 0.2, RANGE = 120; // how much the tile under the pointer grows, and how far its neighbours feel it

/** Bottom dock. Every tile gets an equal share of the window: names show while there is room for them, then only
 *  icons (hover shows the name), then the tiles shrink, and at last the row scrolls. It never leaves the window. */
export function Dock({ active, badges, update, onSearch, fixed }: NavProps & { fixed: boolean }) {
  const { t } = useI18n();
  const { pin } = useSession();
  const groups = useGroups(badges);
  const nav = useNav();
  const outer = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(() => window.innerWidth / uiZoom());
  const tiles = useRef<HTMLElement[]>([]);
  const centers = useRef<number[]>([]);
  const scale = useRef<number[]>([]);
  const raf = useRef(0);
  const pointer = useRef<number | null>(null);
  const n = groups.reduce((s, g) => s + g.items.length, 0);
  const order = groups.map((g) => g.items.map((i) => i.key).join(",")).join("|");
  useFlip(row, null, order);

  const tools = 2 + (update ? 1 : 0) + (pin ? 1 : 0) + (nav.arranging ? 2 : 0);
  const share = Math.floor((avail - 24 - 18 - (tools * 36 + 17) - (groups.length - 1) * 13) / Math.max(1, n));
  const labels = nav.prefs.size === "full" && share >= 56;
  const cell = labels ? Math.min(share, 76) : Math.max(38, Math.min(share, 54));
  const tile = labels ? 42 : Math.min(44, Math.round(cell * 0.82));

  useLayoutEffect(() => {
    const el = outer.current, inner = box.current;
    if (!el || !inner) return;
    const root = document.documentElement;
    const measure = () => {
      setAvail(el.clientWidth);
      // pages, messages and the selection bar keep clear of a dock that stays on screen
      if (fixed) root.style.setProperty("--dock-h", `${inner.offsetHeight + 12}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(inner);
    return () => { ro.disconnect(); root.style.removeProperty("--dock-h"); };
  }, [fixed]);
  useEffect(() => { row.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "nearest", block: "nearest" }); }, [active, cell]);

  const locate = () => {
    const zoom = uiZoom();
    tiles.current = Array.from(row.current?.querySelectorAll<HTMLElement>("[data-tile]") ?? []);
    centers.current = tiles.current.map((x) => { const r = x.getBoundingClientRect(); return (r.left + r.width / 2) / zoom; });
    if (scale.current.length !== tiles.current.length) scale.current = tiles.current.map(() => 1);
  };
  const frame = () => {
    let moving = false;
    tiles.current.forEach((el, i) => {
      const d = pointer.current === null ? Infinity : Math.abs(pointer.current - centers.current[i]);
      const target = d < RANGE ? 1 + MAX * (Math.cos((d / RANGE) * Math.PI) + 1) / 2 : 1;
      scale.current[i] += (target - scale.current[i]) * 0.24;
      if (Math.abs(target - scale.current[i]) > 0.002) moving = true; else scale.current[i] = target;
      el.style.transform = scale.current[i] === 1 ? "" : `scale(${scale.current[i].toFixed(3)})`;
    });
    raf.current = moving ? requestAnimationFrame(frame) : 0;
  };
  const kick = () => { if (!raf.current && !nav.arranging && !reducedMotion()) raf.current = requestAnimationFrame(frame); };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <nav ref={outer} aria-label={t("nav.label")} style={{ viewTransitionName: "nav-bottom" }}
      className={cn("chrome pointer-events-none flex justify-center px-3 pb-3", fixed ? "fixed inset-x-0 bottom-0 z-50" : "w-full")}>
      <div ref={box} className="pointer-events-auto flex min-w-0 max-w-full items-stretch rounded-[20px] border border-[var(--bar-rule)] bg-sidebar px-2 text-sidebar-fg shadow-2xl">
        <div ref={row} className="flex min-w-0 items-start overflow-x-auto overflow-y-hidden pb-2 pt-3 [scrollbar-width:none]"
          onPointerEnter={locate} onScroll={locate}
          onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += document.documentElement.dir === "rtl" ? -e.deltaY : e.deltaY; }}
          onPointerMove={(e) => { if (e.pointerType === "touch") return; if (!tiles.current.length) locate(); pointer.current = e.clientX / uiZoom(); kick(); }}
          onPointerLeave={() => { pointer.current = null; kick(); }}>
          {groups.map((g, gi) => (
            <div key={g.group} role="group" aria-label={t(`group.${g.group}` as Key)} className="flex shrink-0 items-start">
              {gi > 0 && <span aria-hidden className="mx-1.5 w-px shrink-0 self-start bg-[var(--bar-rule)]" style={{ height: tile - 12, marginTop: 6 }} />}
              {g.items.map((it) => <DockTile key={it.key} item={it} isActive={!it.pinned && it.key === active} labels={labels} cell={cell} tile={tile} />)}
            </div>
          ))}
        </div>
        <div className="my-2.5 ms-2 flex shrink-0 items-center border-s border-[var(--bar-rule)] ps-2">
          <ArrangeDone />
          {update && <button type="button" title={t("upd.icon")} aria-label={t("upd.icon")} onClick={() => navigate("updates")} className={cn(BAR_BTN, "u-pop text-accent-on-dark")}><CircleArrowDown /></button>}
          <button type="button" title={`${t("sc.search")} (Ctrl+K)`} aria-label={t("sc.search")} onClick={onSearch} className={BAR_BTN}><Search /></button>
          <LockButton />
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
}

function DockTile({ item, isActive, labels, cell, tile }: { item: Item; isActive: boolean; labels: boolean; cell: number; tile: number }) {
  const it = useItem(item, isActive);
  return (
    <a {...it.props} title={labels ? undefined : item.label} aria-label={item.label} style={{ width: cell }}
      className="group relative flex shrink-0 flex-col items-center gap-1 rounded-xl outline-none">
      <span data-tile style={{ width: tile, height: tile, borderRadius: Math.round(tile * 0.32) }}
        className={cn("relative grid origin-bottom place-items-center transition-colors duration-200 group-focus-visible:ring-2 group-focus-visible:ring-accent-on-dark", tile < 40 ? "[&>svg]:size-[18px]" : "[&>svg]:size-5",
          isActive ? "bg-accent text-accent-fg" : "bg-[var(--bar-tile)] text-sidebar-fg group-hover:bg-[var(--bar-tile-hover)] group-hover:text-sidebar-strong",
          it.arranging && "u-jiggle", it.hidden && "opacity-40")}>
        <Ring refEl={it.ring} />
        {item.pinned ? <Pin className="text-[var(--bar-pin)]" /> : <item.icon />}
        <BadgeCount n={item.badge} corner />
        {it.arranging && <HideToggle hidden={it.hidden} onClick={it.toggleHidden} locked={it.locked || !!item.pinned} />}
      </span>
      {labels && <span className={cn("line-clamp-2 h-[26px] w-full px-0.5 text-center text-[10.5px] leading-[13px]", isActive ? "font-semibold text-sidebar-strong" : "text-sidebar-fg")}>{item.label}</span>}
    </a>
  );
}

// ----------------------------------------------------------------------------- auto-hide
export function AutoHide({ edge, enabled, children }: { edge: NavPosition; enabled: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  if (!enabled) return <>{children}</>;
  const show = () => { clearTimeout(timer.current); setOpen(true); };
  const hide = () => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(false), 380); };
  const vertical = edge === "start" || edge === "end";
  const hidden = vertical ? (edge === "start" ? "u-hide-start" : "u-hide-end") : edge === "top" ? "-translate-y-[110%]" : "translate-y-[130%]";
  // the desktop window has its own title bar above the page; the browser has none
  const strip = { top: isTauri ? "inset-x-0 top-8 h-2" : "inset-x-0 top-0 h-2", bottom: "inset-x-0 bottom-0 h-2", start: "inset-y-0 start-0 w-2", end: "inset-y-0 end-0 w-2" }[edge];
  const line = vertical ? "inset-y-1/3 w-[3px] " + (edge === "start" ? "start-0" : "end-0") : "inset-x-1/3 h-[3px] " + (edge === "top" ? "top-0" : "bottom-0");
  const top = isTauri ? "top-8" : "top-0";
  const place = { top: `inset-x-0 ${top}`, bottom: "inset-x-0 bottom-0", start: `start-0 ${top} bottom-0`, end: `end-0 ${top} bottom-0` }[edge];
  return (
    <>
      <div aria-hidden onPointerEnter={show} onPointerLeave={hide} className={cn("fixed z-[45]", strip)}>
        <span className={cn("absolute rounded-full bg-accent/60 transition-opacity duration-300", open ? "opacity-0" : "opacity-100", line)} />
      </div>
      <div onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}
        className={cn("fixed z-50 transition-transform duration-[420ms] ease-[var(--ease-out)]", place, open ? "translate-x-0 translate-y-0" : hidden, open && edge !== "bottom" && "shadow-2xl",
          edge === "bottom" && "pointer-events-none")}>
        {children}
      </div>
    </>
  );
}

export function Sidebar(props: NavProps) {
  const nav = useNav();
  const { position, size } = nav.prefs;
  const auto = size === "auto";
  if (nav.focus) return null;
  if (position === "top") return <AutoHide edge="top" enabled={auto}><TopBar {...props} mini={size === "icons"} /></AutoHide>;
  if (position === "bottom") return <AutoHide edge="bottom" enabled={auto}><Dock {...props} fixed={!auto} /></AutoHide>;
  return <AutoHide edge={position} enabled={auto}><VerticalBar {...props} position={position} /></AutoHide>;
}
