import { ChevronsLeft, CircleArrowDown, Check, Lock, Minus, Moon, Pin, Plus, Search, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { offsetWithin, useFlip, useLongPress, useSortable } from "../../lib/arrange";
import { isTauri } from "../../lib/engine";
import { useI18n, type Key } from "../../lib/i18n";
import { useLock } from "../../lib/lock";
import { useNav, type NavPosition } from "../../lib/navprefs";
import { GROUPS, KIND_PAGE, PAGES, type Group, type PageDef } from "../../lib/pages";
import { navigate } from "../../lib/router";
import { useSession } from "../../lib/session";
import { useTheme } from "../../lib/theme";
import { cn, reducedMotion, uiZoom } from "../../lib/utils";
import { BrandMark } from "../BrandMark";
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

function BadgeCount({ n, mini }: { n?: number; mini?: boolean }) {
  if (!n) return null;
  return (
    <span key={n} className={cn("u-badge-pulse tabular inline-flex min-w-[18px] items-center justify-center rounded-full bg-gold px-1.5 text-2xs font-bold leading-[18px] text-black",
      mini && "absolute -top-1.5 -end-2 min-w-[16px] px-1 leading-4")}>{n > 99 ? "99+" : n}</span>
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
    <span role="button" aria-label={t(hidden ? "arrange.show" : "arrange.hide")} title={t(hidden ? "arrange.show" : "arrange.hide")}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      className={cn("u-pop absolute -start-1.5 -top-1.5 z-20 flex size-[18px] items-center justify-center rounded-full text-white shadow ring-2 ring-sidebar [&_svg]:!size-3", hidden ? "bg-success" : "bg-danger")}>
      {hidden ? <Plus strokeWidth={3} /> : <Minus strokeWidth={3} />}
    </span>
  );
}

/** Buttons of the bar itself. */
const BAR_BTN = "u-press flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md text-sidebar-muted hover:bg-sidebar-2 hover:text-sidebar-strong [&_svg]:size-4";

function ThemeToggle() {
  const { dark, set } = useTheme();
  const { t } = useI18n();
  return (
    <button type="button" aria-label={t("theme.toggle")} title={t(dark ? "theme.toLight" : "theme.toDark")} onClick={() => set({ theme: dark ? "light" : "dark" })} className={BAR_BTN}>
      <span key={dark ? "d" : "l"} className="u-pop flex">{dark ? <Sun /> : <Moon />}</span>
    </button>
  );
}

function LockButton() {
  const { pin } = useSession();
  const lock = useLock();
  const { t } = useI18n();
  if (!pin) return null;
  return <button type="button" aria-label={t("lock.now")} title={`${t("lock.now")} (Ctrl+L)`} onClick={() => void lock()} className={BAR_BTN}><Lock /></button>;
}

function ArrangeDone() {
  const nav = useNav();
  const { t } = useI18n();
  if (!nav.arranging) return null;
  return (
    <button type="button" onClick={() => nav.setArranging(false)} className="u-pop u-press flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-fg shadow-lg">
      <Check className="size-3.5" />{t("arrange.done")}</button>
  );
}

/** The highlight stretches toward where it is heading while it glides there, then settles back like a drop of ink. */
function jelly(el: HTMLElement | null, dir: "up" | "down" | "left" | "right") {
  if (!el || reducedMotion()) return;
  const origin = { up: "50% 100%", down: "50% 0%", left: "100% 50%", right: "0% 50%" }[dir];
  const k = (n: number) => (dir === "up" || dir === "down" ? `scaleY(${n})` : `scaleX(${n})`);
  el.animate([{ transform: k(1), transformOrigin: origin }, { transform: k(1.28), transformOrigin: origin, offset: 0.35 },
    { transform: k(0.94), transformOrigin: origin, offset: 0.75 }, { transform: k(1), transformOrigin: origin }], { duration: 420, easing: "ease-out" });
}

// ----------------------------------------------------------------------------- top bar
function TopItem({ item, isActive, iconOnly, i, mode, tight }: { item: Item; isActive: boolean; iconOnly: boolean; i: number; mode: "row" | "stack" | "stack-tight"; tight: boolean }) {
  const it = useItem(item, isActive);
  const stacked = mode !== "row" && !iconOnly;
  return (
    <a {...it.props} title={iconOnly || mode === "stack-tight" ? item.label : undefined} aria-label={item.label}
      className={cn("group relative z-[1] flex shrink-0 items-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-accent-on-dark",
        stacked ? cn("flex-col justify-center gap-0.5 py-1 text-2xs leading-tight", mode === "stack" ? "px-1.5" : "px-1") : cn("py-1.5 text-xs", tight ? "gap-1 px-2" : "gap-1.5 px-2.5"),
        isActive ? "font-semibold text-sidebar-strong" : "text-sidebar-fg hover:text-sidebar-strong", it.arranging && (i % 2 ? "u-jiggle-b" : "u-jiggle"), it.hidden && "opacity-40")}>
      <Ring refEl={it.ring} />
      <span className="relative shrink-0"><item.icon className={cn("size-4", isActive ? "text-accent-on-dark" : "text-sidebar-muted group-hover:text-sidebar-fg")} />
        {(iconOnly || stacked) && <BadgeCount n={item.badge} mini />}</span>
      {!iconOnly && <span className={cn(!stacked ? "max-w-[150px] truncate" : mode === "stack" ? "max-w-[92px] truncate" : "line-clamp-2 max-w-[62px] text-center leading-[1.2]")}>{item.label}</span>}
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
  const pillRef = useRef<HTMLSpanElement>(null);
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
      setPill((prev) => {
        if (prev && !first.current && Math.abs(prev.left - o.x) > 4) jelly(pillRef.current, o.x > prev.left ? "right" : "left");
        return { left: o.x, width: o.w };
      });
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
      className="chrome relative z-50 flex h-14 w-full shrink-0 select-none items-center gap-3 bg-sidebar text-sidebar-fg">
      {rtl && controls}
      <div data-tauri-drag-region className={cn("flex min-w-0 flex-1 items-center pe-3 ps-4", level >= 1 ? "gap-2" : "gap-3")}>
        <a href="#/dashboard" className="flex shrink-0 items-center gap-2 font-display text-lg font-semibold text-sidebar-strong"><BrandMark className="size-6" />UniStaff</a>
        <div ref={navRef} data-tauri-drag-region className="relative flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-hidden px-2 py-1">
          {pill && (
            <span ref={pillRef} aria-hidden className="pointer-events-none absolute inset-y-1 rounded-md bg-sidebar-2"
              style={{ left: pill.left, width: pill.width, transition: first.current ? "none" : "left 320ms var(--ease-out), width 320ms var(--ease-out)" }}>
              <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-accent-on-dark" />
            </span>
          )}
          {groups.map((g, gi) => (
            <div key={g.group} className="flex shrink-0 items-center gap-0.5">
              {gi > 0 && <span className={cn("h-5 w-px bg-[var(--bar-rule)]", level >= 1 ? "mx-0.5" : "mx-1.5")} />}
              {g.items.map((it, i) => <TopItem key={it.key} item={it} i={i} isActive={activeKey(it)} iconOnly={iconsOnly(activeKey(it), g.group)} mode={mode} tight={level >= 1} />)}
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
  const icon = <span className="relative"><item.icon className={cn("shrink-0", iconOnly ? "size-[18px]" : "size-4", isActive ? "text-accent-on-dark" : "text-sidebar-muted group-hover:text-sidebar-fg")} />
    {iconOnly && <BadgeCount n={item.badge} mini />}</span>;
  return (
    <a {...it.props} title={iconOnly ? item.label : undefined} aria-label={item.label}
      className={cn("group relative z-[1] flex items-center gap-3 rounded-md py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent-on-dark", iconOnly ? "justify-center px-0" : "px-3",
        isActive ? "font-semibold text-sidebar-strong" : "text-sidebar-fg hover:bg-sidebar-2/50 hover:text-sidebar-strong", it.arranging && (i % 2 ? "u-jiggle-b" : "u-jiggle"), it.hidden && "opacity-40")}>
      <Ring refEl={it.ring} />
      {!iconOnly && <span aria-hidden className={cn("size-[11px] shrink-0 rounded-full border-[1.5px] transition-[background-color,border-color,transform] duration-300", isActive && "scale-110",
        item.pinned ? "border-sidebar-muted" : isActive ? "border-accent-on-dark bg-accent-on-dark" : "border-sidebar-muted/70 group-hover:border-sidebar-fg")} />}
      {!iconOnly && <span className="u-nav-label min-w-0 flex-1 truncate">{item.label}</span>}
      {!iconOnly && <BadgeCount n={item.badge} />}
      {icon}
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
  const pillRef = useRef<HTMLSpanElement>(null);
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
      setPill((prev) => {
        if (prev && !first.current && Math.abs(prev.top - o.y) > 4) jelly(pillRef.current, o.y > prev.top ? "down" : "up");
        return { top: o.y, height: o.h };
      });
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
      <div className={cn("flex shrink-0 items-center gap-3 pb-5 pt-6", narrow ? "justify-center px-2" : "px-5")}>
        <BrandMark className={cn("shrink-0", narrow ? "size-7" : "size-8")} />
        {!narrow && (
          <div className="u-nav-label min-w-0 leading-tight">
            <div className="font-display text-xl font-semibold text-sidebar-strong">UniStaff</div>
            <div className="truncate text-xs text-sidebar-muted">{t("app.short")}</div>
          </div>
        )}
      </div>
      <button type="button" onClick={onSearch} title={narrow ? t("sc.search") : undefined} aria-label={t("sc.search")}
        className={cn("u-press mb-1 flex shrink-0 items-center gap-2.5 rounded-md border border-[var(--bar-rule)] bg-sidebar-2/60 py-2 text-xs text-sidebar-muted hover:text-sidebar-fg", narrow ? "mx-2 justify-center px-0" : "mx-3 px-3")}>
        <Search className="size-3.5" />
        {!narrow && <><span className="u-nav-label flex-1 text-start">{t("a.search")}</span><kbd dir="ltr" className="rounded border border-[var(--bar-rule)] px-1.5 font-sans text-2xs">Ctrl K</kbd></>}
      </button>
      <nav aria-label={t("nav.label")} className={cn("min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-4", narrow ? "px-2" : "px-3")}>
        <div ref={box} className="relative">
          {pill && (
            <span ref={pillRef} aria-hidden className="pointer-events-none absolute inset-x-0 rounded-md bg-sidebar-2"
              style={{ top: pill.top, height: pill.height, transition: first.current ? "none" : "top 320ms var(--ease-out), height 320ms var(--ease-out)" }}>
              <span className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-accent-on-dark" />
            </span>
          )}
          {groups.map((g, gi) => (
            <div key={g.group} className="mt-4 first:mt-1">
              {!narrow ? <div className="u-nav-label px-3 pb-1.5 text-2xs font-semibold tracking-wide text-sidebar-muted">{t(`group.${g.group}` as Key)}</div>
                : gi > 0 && <div className="mx-3 mb-3 border-t border-[var(--bar-rule)]" />}
              <div className="flex flex-col gap-px">
                {g.items.map((it, i) => <SideItem key={it.key} item={it} i={i} isActive={!it.pinned && it.key === active} iconOnly={narrow} />)}
              </div>
            </div>
          ))}
        </div>
      </nav>
      {nav.arranging && <div className="flex shrink-0 justify-center pb-2"><ArrangeDone /></div>}
      {update && (
        <a href="#/updates" title={narrow ? t("upd.icon") : undefined}
          className={cn("mb-3 flex shrink-0 items-center gap-2.5 rounded-md border border-accent-on-dark/40 py-2 text-xs font-medium text-accent-on-dark hover:bg-sidebar-2", narrow ? "mx-2 justify-center" : "mx-3 px-3")}>
          <CircleArrowDown className="size-4 shrink-0" />{!narrow && t("upd.icon")}
        </a>
      )}
      <div className={cn("flex shrink-0 items-center gap-0.5 border-t border-[var(--bar-rule)] py-2.5 text-sidebar-muted", narrow ? "flex-col px-1" : "px-3")}>
        <ThemeToggle />
        <LockButton />
        <button type="button" className={BAR_BTN} title={t(narrow ? "nav.expand" : "nav.collapse")} aria-label={t(narrow ? "nav.expand" : "nav.collapse")}
          onClick={() => nav.set({ size: narrow ? "full" : "icons", ...(narrow && nav.prefs.width < 200 ? { width: 240 } : {}) }, false)}>
          <ChevronsLeft className={cn("transition-transform duration-500", ((position === "start") === (document.documentElement.dir === "rtl")) !== narrow && "rotate-180")} /></button>
        <span className={cn("tabular text-2xs opacity-70", !narrow && "ms-auto px-2")} dir="ltr">v{version}</span>
      </div>
      <div onPointerDown={startResize} aria-hidden className={cn("absolute inset-y-0 z-10 w-1.5 cursor-col-resize transition-colors hover:bg-accent/60",
        position === "start" ? "-end-0.5" : "-start-0.5")} />
    </aside>
  );
}

// ----------------------------------------------------------------------------- dock
/** Every page has its own colour, like an app: found by colour before the name is read. [top, bottom] of the tile. */
const TILE: Record<string, [string, string]> = {
  dashboard: ["#23835c", "#0f4a31"], employees: ["#4594db", "#1f63a8"],
  documents: ["#6385c4", "#365694"], assignments: ["#a9825a", "#74522f"], leaves: ["#34a673", "#176446"], attendance: ["#3ca39d", "#1c6a67"], recognition: ["#dd9c30", "#a5660e"],
  career: ["#7779cd", "#4648a0"], training: ["#9a6fc4", "#643c92"], files: ["#c96a96", "#8e3a64"],
  payroll: ["#4f9e5c", "#286a35"], advances: ["#d98245", "#9c4d17"],
  tasks: ["#dc6a5f", "#a43830"], archive: ["#8a8f74", "#585d44"], reports: ["#5a8fd0", "#2f5c97"],
  users: ["#7d8a96", "#4b5661"], settings: ["#919ca6", "#57616b"], updates: ["#61a4b8", "#2e697e"], theme: ["#4a5661", "#1d242a"], update: ["#f0c869", "#c08a22"],
};
const PAPER: [string, string] = ["#ffffff", "#e3e9e4"]; // light tiles, with dark glyphs
const SEP = 13;      // a separator with its room
const PAD = 7;       // glass around the tiles
const PEAK = 0.55;   // the tile under the pointer is this much larger
const REACH = 2.6;   // …and its neighbours follow, this many tiles away

/** The navigation as a macOS dock: a pane of glass with one app tile per page. Tiles grow out of the dock under the
 *  pointer and push their neighbours aside, the glass widens with them, the page's name floats above, a tile hops when
 *  it is opened and the open page has a dot under it.
 *
 *  The movement runs outside React: tiles and slots only get transforms. The spot under the pointer never moves, so
 *  the tile aimed at stays there. */
export function Dock({ active, badges, update, onSearch, fixed }: NavProps & { fixed: boolean }) {
  const { t } = useI18n();
  const nav = useNav();
  const { pin } = useSession();
  const lock = useLock();
  const { dark, set } = useTheme();
  const groups = useGroups(badges);
  const editing = nav.arranging;
  const screen = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  const glass = useRef<HTMLSpanElement>(null);
  const order = groups.map((g) => g.items.map((i) => i.key).join(",")).join("|");
  useFlip(dock, null, order);

  // tile size: the user's choice, smaller when the window can't hold them all
  const count = groups.reduce((n, g) => n + g.items.length, 0) + 2 + (update ? 1 : 0) + (pin ? 1 : 0);
  const [room, setRoom] = useState(() => window.innerWidth / uiZoom());
  const share = Math.floor((room - 24 - 2 * PAD - groups.length * SEP) / (count + PEAK * REACH)); // with room to grow under the pointer
  const gap = share < 40 ? 5 : 8;
  const size = Math.max(18, Math.min(nav.prefs.size === "icons" ? 38 : 50, share - gap));
  useLayoutEffect(() => {
    const el = screen.current, d = dock.current;
    if (!el || !d) return;
    const root = document.documentElement;
    const read = () => {
      setRoom(el.clientWidth);
      if (fixed) root.style.setProperty("--dock-h", `${d.offsetHeight + 8}px`); // pages and messages keep clear of it
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el); ro.observe(d);
    return () => { ro.disconnect(); root.style.removeProperty("--dock-h"); };
  }, [fixed]);

  // ------------------------------------------------------------ magnification
  const slots = useRef<{ el: HTMLElement; tile: HTMLElement | null; left: number; w: number; k: number }[]>([]);
  const pointer = useRef<number | null>(null); // null: the pointer is elsewhere
  const anchor = useRef(0);                    // where it last was (the tiles settle around it)
  const frame = useRef(0);
  const clock = useRef(0);
  const measure = () => {
    if (!dock.current || slots.current.some((s) => s.k !== 1)) return; // only at rest
    slots.current = [...dock.current.querySelectorAll<HTMLElement>("[data-slot]")].map((el) => {
      const r = el.getBoundingClientRect();
      return { el, tile: el.querySelector<HTMLElement>("[data-tile]"), left: r.left, w: r.width, k: 1 };
    }).sort((a, b) => a.left - b.left);
  };
  const paint = (now: number) => {
    const ease = 1 - Math.exp(-Math.min(40, now - clock.current || 16) / 58); // the same speed at 60 and 144 Hz
    clock.current = now;
    const x = pointer.current;
    let moving = false, total = 0, before = 0;
    for (const s of slots.current) {
      const far = x === null || editing || !s.tile ? 1 : Math.abs(x - s.left - s.w / 2) / (s.w * REACH);
      const goal = far >= 1 ? 1 : 1 + (PEAK * (Math.cos(far * Math.PI) + 1)) / 2;
      s.k += (goal - s.k) * ease;
      if (Math.abs(goal - s.k) < 0.002) s.k = goal; else moving = true;
      const grown = size * (s.k - 1);
      total += grown;
      before += grown * Math.max(0, Math.min(1, (anchor.current - s.left) / s.w)); // growth to the left of the pointer
    }
    let sum = 0;
    for (const s of slots.current) {
      const grown = size * (s.k - 1);
      const shift = sum + grown / 2 - before;
      sum += grown;
      s.el.style.translate = total < 0.05 ? "" : `${shift.toFixed(2)}px 0`;
      if (!s.tile) continue;
      s.tile.style.transform = s.k === 1 ? "" : `scale(${s.k.toFixed(4)})`;
      s.el.style.setProperty("--k", s.k.toFixed(3));
    }
    if (glass.current) { glass.current.style.left = `${(-before).toFixed(2)}px`; glass.current.style.right = `${(before - total).toFixed(2)}px`; }
    frame.current = moving ? requestAnimationFrame(paint) : 0;
  };
  const start = () => { if (!frame.current) { clock.current = performance.now(); frame.current = requestAnimationFrame(paint); } };
  const follow = (e: React.PointerEvent) => {
    if (e.pointerType === "touch" || editing || reducedMotion()) return;
    if (!frame.current) measure();
    pointer.current = anchor.current = e.clientX;
    start();
  };
  const settle = () => { pointer.current = null; if (slots.current.some((s) => s.k !== 1)) start(); };
  // tiles came, went or changed places: start again from their new places
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    for (const s of slots.current) { s.el.style.translate = ""; s.el.style.removeProperty("--k"); if (s.tile) s.tile.style.transform = ""; }
    slots.current = [];
    if (glass.current) glass.current.style.left = glass.current.style.right = "";
    if (editing || pointer.current === null) return;
    measure();
    start();
  }, [`${size}|${editing}|${count}|${order}`]); // eslint-disable-line
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);

  const separator = <span data-slot aria-hidden className="u-dock-sep" style={{ width: SEP }} />;
  const tool = (label: string, face: ReactNode, run: () => void, colours = PAPER, ink = "#2f3f37") => (
    <button type="button" data-slot aria-label={label} onClick={run} className="u-dock-slot"><Tile label={label} colours={colours} ink={ink}>{face}</Tile></button>
  );
  return (
    <div ref={screen} className={cn("chrome pointer-events-none flex flex-col items-center gap-2 pb-2", fixed ? "fixed inset-x-0 bottom-0 z-40" : "w-full")}>
      {editing && <div className="pointer-events-auto"><ArrangeDone /></div>}
      <nav ref={dock} aria-label={t("nav.label")} onPointerEnter={follow} onPointerMove={follow} onPointerLeave={settle} data-editing={editing || undefined}
        style={{ "--s": `${size}px`, "--gap": `${gap}px`, padding: PAD, paddingBottom: PAD + 5 } as CSSProperties} className="u-dock pointer-events-auto relative flex items-end">
        <span ref={glass} aria-hidden className="u-dock-glass" />
        {groups.map((g, gi) => (
          <div key={g.group} role="group" aria-label={t(`group.${g.group}` as Key)} className="flex items-end">
            {gi > 0 && separator}
            {g.items.map((it, i) => <DockItem key={it.key} item={it} i={i} isActive={!it.pinned && it.key === active} />)}
          </div>
        ))}
        {separator}
        {update && tool(t("upd.icon"), <CircleArrowDown />, () => navigate("updates"), TILE.update, "#fff")}
        {tool(t("sc.search"), <Search />, onSearch)}
        {pin && tool(t("lock.now"), <Lock />, () => void lock())}
        {tool(t(dark ? "theme.toLight" : "theme.toDark"), <span key={dark ? "d" : "l"} className="u-pop flex text-gold">{dark ? <Sun /> : <Moon />}</span>, () => set({ theme: dark ? "light" : "dark" }), TILE.theme)}
      </nav>
    </div>
  );
}

function Tile({ label, colours, ink = "#fff", badge, className, children }: { label: string; colours: [string, string]; ink?: string; badge?: number; className?: string; children: ReactNode }) {
  return (
    <>
      <span data-tile className={cn("u-dock-tile", className)} style={{ "--a": colours[0], "--b": colours[1], color: ink } as CSSProperties}>{children}<BadgeCount n={badge} mini /></span>
      <span className="u-dock-name" aria-hidden dir="auto">{label}</span>
    </>
  );
}

function DockItem({ item, isActive, i }: { item: Item; isActive: boolean; i: number }) {
  const it = useItem(item, isActive);
  /** A tile hops when its page is opened. */
  const hop = (e: React.MouseEvent<HTMLElement>) => {
    it.props.onClick(e);
    if (e.defaultPrevented || isActive || reducedMotion()) return;
    e.currentTarget.querySelector<HTMLElement>("[data-tile]")?.animate(
      [{ translate: "0 0", easing: "cubic-bezier(.2,.7,.4,1)" }, { translate: "0 -16px", easing: "cubic-bezier(.6,0,.8,.4)", offset: 0.35 },
        { translate: "0 0", easing: "cubic-bezier(.2,.7,.4,1)", offset: 0.68 }, { translate: "0 -5px", easing: "cubic-bezier(.6,0,.8,.4)", offset: 0.84 }, { translate: "0 0" }], { duration: 620 });
  };
  return (
    <a {...it.props} onClick={hop} data-slot data-page={item.key} aria-label={item.badge ? `${item.label} (${item.badge})` : item.label}
      className={cn("u-dock-slot", it.arranging && (i % 2 ? "u-jiggle-b" : "u-jiggle"), it.hidden && "opacity-40")}>
      <Ring refEl={it.ring} />
      <Tile label={item.label} colours={item.pinned ? PAPER : TILE[item.key] ?? TILE.settings} ink={item.pinned ? "#8a5a0c" : undefined} badge={item.badge}>
        {item.key === "dashboard" ? <BrandMark /> : <item.icon />}
      </Tile>
      <span aria-hidden className={cn("u-dock-dot", isActive && "opacity-100")} />
      {it.arranging && <HideToggle hidden={it.hidden} onClick={it.toggleHidden} locked={it.locked || !!item.pinned} />}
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
