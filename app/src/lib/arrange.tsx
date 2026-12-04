import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

/** Offset of el inside box in CSS pixels (unaffected by zoom or display scaling). */
export function offsetWithin(el: HTMLElement, box: HTMLElement) {
  let x = 0, y = 0;
  for (let n: HTMLElement | null = el; n && n !== box; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft; y += n.offsetTop;
    if (!box.contains(n.offsetParent)) break;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** FLIP: items with [data-flip] glide to their new place, only when the order signature changed. */
export function useFlip(ref: RefObject<HTMLElement | null>, skipKey: string | null, order: string) {
  const pos = useRef(new Map<string, { x: number; y: number }>());
  const last = useRef(order);
  useLayoutEffect(() => {
    const changed = last.current !== order;
    last.current = order;
    const zoom = parseFloat(getComputedStyle(document.documentElement).zoom || "1") || 1;
    const next = new Map<string, { x: number; y: number }>();
    ref.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const k = el.dataset.flip!;
      const r = el.getBoundingClientRect();
      const p = { x: r.left / zoom, y: r.top / zoom };
      next.set(k, p);
      const b = pos.current.get(k);
      if (changed && b && k !== skipKey && (Math.abs(b.x - p.x) > 1 || Math.abs(b.y - p.y) > 1))
        el.animate([{ translate: `${b.x - p.x}px ${b.y - p.y}px` }, { translate: "0 0" }], { duration: 260, easing: "cubic-bezier(0.22,1,0.36,1)" });
    });
    pos.current = next;
  });
}

/** Long-press (480 ms) that fills a ring, then calls onLong. Returns handlers and a ref to the ring progress element. */
export function useLongPress(onLong: () => void, ms = 480) {
  const timer = useRef(0);
  const raf = useRef(0);
  const ring = useRef<HTMLElement | null>(null);
  const fired = useRef(false);
  const start0 = useRef({ x: 0, y: 0 });
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    cancelAnimationFrame(raf.current);
    if (ring.current) { ring.current.style.opacity = "0"; ring.current.style.setProperty("--p", "0"); }
  }, []);
  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    fired.current = false;
    start0.current = { x: e.clientX, y: e.clientY };
    const t0 = performance.now();
    const tick = () => {
      const p = Math.min(100, ((performance.now() - t0) / ms) * 100);
      if (ring.current && p > 12) { ring.current.style.opacity = "1"; ring.current.style.setProperty("--p", String(p)); }
      if (p < 100) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    timer.current = window.setTimeout(() => {
      fired.current = true;
      cancel();
      try { navigator.vibrate?.(15); } catch { /* not supported */ }
      onLong();
    }, ms);
  }, [ms, onLong, cancel]);
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (Math.hypot(e.clientX - start0.current.x, e.clientY - start0.current.y) > 6) cancel();
  }, [cancel]);
  /** true if the click that follows was the long-press (so it should not navigate) */
  const consumed = () => { const f = fired.current; fired.current = false; return f; };
  return { handlers: { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerLeave: cancel, onPointerCancel: cancel }, ring, consumed };
}
