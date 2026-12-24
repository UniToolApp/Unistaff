import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { reducedMotion } from "./utils";

export type Theme = "light" | "dark" | "system";
export type Accent = "green" | "blue" | "orange" | "graphite";
export type NavTone = "dark" | "light" | "accent";
export type Backdrop = "none" | "paper" | "dots" | "gradient";
export type Density = "comfortable" | "medium" | "compact";
export type Motion = "system" | "reduce";

export interface Look { theme: Theme; accent: Accent; navTone: NavTone; backdrop: Backdrop; density: Density; zoom: number; motion: Motion }

const P = "unistaff.";
const DEF: Look = { theme: "light", accent: "green", navTone: "dark", backdrop: "none", density: "comfortable", zoom: 100, motion: "system" };

export function readLook(): Look {
  const g = (k: keyof Look) => localStorage.getItem(P + k);
  return {
    theme: (g("theme") as Theme) || DEF.theme,
    accent: (g("accent") as Accent) || DEF.accent,
    navTone: (g("navTone") as NavTone) || DEF.navTone,
    backdrop: (g("backdrop") as Backdrop) || DEF.backdrop,
    density: (g("density") as Density) || DEF.density,
    zoom: Number(g("zoom")) || DEF.zoom,
    motion: (g("motion") as Motion) || DEF.motion,
  };
}

const mq = () => window.matchMedia("(prefers-color-scheme: dark)");
export const resolvedTheme = (t: Theme) => (t === "system" ? (mq().matches ? "dark" : "light") : t);

/** Applied before the first paint (main.tsx) and on every change. */
export function applyLook(l: Look) {
  const r = document.documentElement;
  r.dataset.theme = resolvedTheme(l.theme);
  r.dataset.accent = l.accent;
  r.dataset.navtone = l.navTone;
  r.dataset.backdrop = l.backdrop;
  r.dataset.density = l.density;
  r.style.zoom = String(l.zoom / 100);
  r.style.setProperty("--zoom", String(l.zoom / 100));
  if (l.motion === "reduce") r.dataset.motion = "reduce";
  else delete r.dataset.motion;
}

/** Accent, bar colour and background cross-fade for a moment. */
function fade(apply: () => void) {
  const root = document.documentElement;
  if (!reducedMotion()) {
    root.classList.add("u-theme-anim");
    window.setTimeout(() => root.classList.remove("u-theme-anim"), 380);
  }
  apply();
}

// where the user last clicked: a light/dark switch spreads from there
let lastPointer: { x: number; y: number; at: number } | null = null;
window.addEventListener("pointerdown", (e) => { lastPointer = { x: e.clientX, y: e.clientY, at: Date.now() }; }, true);

/** Switch light/dark with the new theme growing as a circle from the click (or from the top corner). */
function reveal(apply: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  const root = document.documentElement;
  if (!doc.startViewTransition || reducedMotion()) { fade(apply); return; }
  const p = lastPointer && Date.now() - lastPointer.at < 1500 ? lastPointer : { x: root.dir === "rtl" ? 40 : window.innerWidth - 40, y: 30 };
  const r = Math.hypot(Math.max(p.x, window.innerWidth - p.x), Math.max(p.y, window.innerHeight - p.y));
  root.classList.add("vt-theme");
  const vt = doc.startViewTransition(apply);
  vt.ready.then(() => root.animate({ clipPath: [`circle(0px at ${p.x}px ${p.y}px)`, `circle(${r}px at ${p.x}px ${p.y}px)`] },
    { duration: 650, easing: "cubic-bezier(.55,.05,.25,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => undefined);
  void vt.finished.finally(() => root.classList.remove("vt-theme"));
}

interface ThemeCtx { look: Look; set: (patch: Partial<Look>) => void; reset: () => void; dark: boolean }
const Ctx = createContext<ThemeCtx>(null!);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [look, setLook] = useState<Look>(readLook);
  const [, force] = useState(0);
  useEffect(() => { applyLook(look); }, [look]);
  useEffect(() => {
    const m = mq();
    const on = () => { if (look.theme === "system") reveal(() => { applyLook(look); force((x) => x + 1); }); };
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [look]);
  const cur = useRef(look);
  cur.current = look;
  const set = useCallback((patch: Partial<Look>) => {
    const n = { ...cur.current, ...patch };
    for (const [k, v] of Object.entries(patch)) localStorage.setItem(P + k, String(v));
    const apply = () => { applyLook(n); cur.current = n; flushSync(() => setLook(n)); };
    if ("theme" in patch && resolvedTheme(n.theme) !== document.documentElement.dataset.theme) reveal(apply);
    else if ("accent" in patch || "navTone" in patch || "backdrop" in patch) fade(apply);
    else apply();
  }, []);
  const reset = useCallback(() => {
    Object.keys(DEF).forEach((k) => localStorage.removeItem(P + k));
    fade(() => { applyLook(DEF); flushSync(() => setLook(DEF)); });
  }, []);
  return <Ctx.Provider value={{ look, set, reset, dark: resolvedTheme(look.theme) === "dark" }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
