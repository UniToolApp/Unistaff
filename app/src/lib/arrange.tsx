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

/**
 * Pointer-driven reordering (no HTML5 drag-and-drop: the Windows webview reserves that for dropping files).
 * Give each item `data-sort-id` and `data-sort-group`, and spread `start(id, group)` on the item (or its handle).
 * While dragging, `onMove(dragged, over)` is called each time the pointer enters another item of the same group.
 */
let sortDragging: { id: string; group: string } | null = null;
export function useSortable(onMove: (from: string, to: string) => void, onEnd?: () => void) {
  const move = useRef(onMove);
  move.current = onMove;
  const end = useRef(onEnd);
  end.current = onEnd;
  const start = useCallback((id: string, group: string) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("input,button:not([data-sort-handle]),select,textarea")) return;
    const x0 = e.clientX, y0 = e.clientY;
    let active = false;
    let last: string | undefined; // just swapped with: it is still gliding away under the pointer
    const onPM = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
        active = true;
        sortDragging = { id, group };
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        document.querySelector(`[data-sort-group="${group}"][data-sort-id="${CSS.escape(id)}"]`)?.setAttribute("data-sorting", "");
      }
      const over = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>(`[data-sort-group="${group}"]`);
      const oid = over?.dataset.sortId;
      if (!oid || oid === last) return;
      last = oid;
      if (oid !== id) move.current(id, oid);
    };
    const onPU = () => {
      window.removeEventListener("pointermove", onPM);
      window.removeEventListener("pointerup", onPU);
      window.removeEventListener("pointercancel", onPU);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      document.querySelectorAll("[data-sorting]").forEach((n) => n.removeAttribute("data-sorting"));
      if (active) {
        sortDragging = null;
        // swallow the click that follows a drag
        const swallow = (c: MouseEvent) => { c.preventDefault(); c.stopPropagation(); };
        window.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallow, true), 60);
        end.current?.();
      }
    };
    window.addEventListener("pointermove", onPM);
    window.addEventListener("pointerup", onPU);
    window.addEventListener("pointercancel", onPU);
  }, []);
  return { start, isDragging: () => sortDragging !== null };
}
