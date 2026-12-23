import { useLayoutEffect, type RefObject } from "react";

/** The open dialog on top of the others, if any. */
export function topDialog(): HTMLDialogElement | null {
  const all = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
  return all.length ? all[all.length - 1] : null;
}

/** Show an element in the browser's top layer (`popover="manual"`), above an open dialog.
 *  Without this, messages shown while a dialog is open stay behind it. */
export function raise(el: HTMLElement | null) {
  if (!el?.showPopover) return;
  try {
    if (el.matches(":popover-open")) { if (!topDialog()) return; el.hidePopover(); }
    el.showPopover();
  } catch { /* not connected yet */ }
}

/** Keep `ref` in the top layer while `on`; it is raised again each time `key` changes. */
export function useTopLayer(ref: RefObject<HTMLElement | null>, on: boolean, key: unknown) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (on) raise(el);
    else if (el.matches(":popover-open")) el.hidePopover();
  }, [ref, on, key]);
}
