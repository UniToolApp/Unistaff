import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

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

/** Colour changes crossfade as one snapshot (cheap), instead of transitioning every element. */
export function animateThemeChange(apply: () => void = () => undefined) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const root = document.documentElement;
  if (!doc.startViewTransition || root.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(); return; }
  root.classList.add("u-theme-vt");
  const vt = doc.startViewTransition(apply) as { finished?: Promise<void> };
  void vt.finished?.finally(() => root.classList.remove("u-theme-vt"));
}

interface ThemeCtx { look: Look; set: (patch: Partial<Look>) => void; reset: () => void; dark: boolean }
const Ctx = createContext<ThemeCtx>(null!);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [look, setLook] = useState<Look>(readLook);
  const [, force] = useState(0);
  useEffect(() => { applyLook(look); }, [look]);
  useEffect(() => {
    const m = mq();
    const on = () => { if (look.theme === "system") animateThemeChange(() => { applyLook(look); force((x) => x + 1); }); };
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [look]);
  const cur = useRef(look);
  cur.current = look;
  const set = useCallback((patch: Partial<Look>) => {
    const n = { ...cur.current, ...patch };
    for (const [k, v] of Object.entries(patch)) localStorage.setItem(P + k, String(v));
    const apply = () => { applyLook(n); cur.current = n; flushSync(() => setLook(n)); };
    if ("theme" in patch || "accent" in patch || "navTone" in patch) animateThemeChange(apply);
    else apply();
  }, []);
  const reset = useCallback(() => {
    Object.keys(DEF).forEach((k) => localStorage.removeItem(P + k));
    animateThemeChange(() => { applyLook(DEF); flushSync(() => setLook(DEF)); });
  }, []);
  return <Ctx.Provider value={{ look, set, reset, dark: resolvedTheme(look.theme) === "dark" }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
