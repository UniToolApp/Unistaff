import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { GROUPS, PAGES, type Group } from "./pages";

export type NavPosition = "top" | "start" | "end" | "bottom";
export type NavSize = "full" | "icons" | "auto";
export interface Pinned { kind: string; id: number; title: string }
export interface NavPrefs {
  layout: number;
  position: NavPosition;
  size: NavSize;
  width: number;
  order: Record<string, string[]>;
  hidden: string[];
  pinLast: boolean;
}

const LS = "unistaff.nav";
const LAYOUT = 1;
export const NAV_DEFAULTS: NavPrefs = {
  layout: LAYOUT, position: "top", size: "full", width: 240, hidden: [], pinLast: true,
  order: Object.fromEntries(GROUPS.map((g) => [g, PAGES.filter((p) => p.group === g).map((p) => p.id)])),
};

function read(): NavPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(LS) || "null");
    if (!p || p.layout !== LAYOUT) return NAV_DEFAULTS;
    const order = { ...NAV_DEFAULTS.order };
    for (const g of GROUPS) {
      const saved: string[] = (p.order?.[g] || []).filter((id: string) => NAV_DEFAULTS.order[g].includes(id));
      order[g] = [...saved, ...NAV_DEFAULTS.order[g].filter((id) => !saved.includes(id))];
    }
    return { ...NAV_DEFAULTS, ...p, order };
  } catch {
    return NAV_DEFAULTS;
  }
}

export function withTransition(change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!doc.startViewTransition || document.documentElement.dataset.motion === "reduce"
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { change(); return; }
  doc.startViewTransition(() => flushSync(change));
}

interface NavCtx {
  prefs: NavPrefs;
  set: (patch: Partial<NavPrefs>, animate?: boolean) => void;
  reset: () => void;
  focus: boolean;
  setFocus: (v: boolean) => void;
  arranging: boolean;
  setArranging: (v: boolean) => void;
  pinned: Pinned | null;
  setPinned: (p: Pinned | null) => void;
  moveItem: (group: Group, from: string, to: string) => void;
  toggleHidden: (id: string) => void;
}
const Ctx = createContext<NavCtx>(null!);

export function NavProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<NavPrefs>(read);
  const [focus, setFocusState] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [pinned, setPinnedState] = useState<Pinned | null>(() => {
    try { return JSON.parse(localStorage.getItem("unistaff.pinned") || "null"); } catch { return null; }
  });
  const current = useRef(prefs);
  current.current = prefs;
  useEffect(() => { localStorage.setItem(LS, JSON.stringify(prefs)); }, [prefs]);

  const set = useCallback((patch: Partial<NavPrefs>, animate = true) => {
    const apply = () => setPrefs((p) => ({ ...p, ...patch }));
    const cur = current.current;
    const side = (p: NavPosition) => p === "start" || p === "end";
    const sizeOnly = Object.keys(patch).every((k) => k === "size" || k === "width");
    // A side bar changing only its size animates its width in CSS; moving it uses the slide.
    if (animate && !(sizeOnly && side(cur.position) && patch.size !== "auto" && cur.size !== "auto")) withTransition(apply);
    else apply();
  }, []);
  const reset = useCallback(() => withTransition(() => setPrefs(NAV_DEFAULTS)), []);
  const setFocus = useCallback((v: boolean) => withTransition(() => setFocusState(v)), []);
  const setPinned = useCallback((p: Pinned | null) => {
    setPinnedState(p);
    localStorage.setItem("unistaff.pinned", JSON.stringify(p));
  }, []);
  const moveItem = useCallback((group: Group, from: string, to: string) => {
    setPrefs((p) => {
      const list = [...p.order[group]];
      const a = list.indexOf(from), b = list.indexOf(to);
      if (a < 0 || b < 0 || a === b) return p;
      list.splice(a, 1);
      list.splice(b, 0, from);
      return { ...p, order: { ...p.order, [group]: list } };
    });
  }, []);
  const toggleHidden = useCallback((id: string) => {
    if (PAGES.find((x) => x.id === id)?.locked) return;
    setPrefs((p) => ({ ...p, hidden: p.hidden.includes(id) ? p.hidden.filter((x) => x !== id) : [...p.hidden, id] }));
  }, []);

  return (
    <Ctx.Provider value={{ prefs, set, reset, focus, setFocus, arranging, setArranging, pinned, setPinned, moveItem, toggleHidden }}>
      {children}
    </Ctx.Provider>
  );
}
export const useNav = () => useContext(Ctx);
