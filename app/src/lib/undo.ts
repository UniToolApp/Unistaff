/** Ctrl+Z / Ctrl+Y for deletions: the last actions of this session, newest last. */
export interface Step { undo: () => Promise<unknown>; redo: () => Promise<unknown> }
let done: Step[] = [];
let undone: Step[] = [];

export function remember(s: Step) { done = [...done.slice(-19), s]; undone = []; }

/** Returns false when there is nothing to undo. A step that fails is dropped and its error passed on. */
export async function undoLast() {
  const s = done.pop();
  if (!s) return false;
  await s.undo();
  undone.push(s);
  return true;
}
export async function redoLast() {
  const s = undone.pop();
  if (!s) return false;
  await s.redo();
  done.push(s);
  return true;
}
/** Undo one given step (the "Undo" button of a message). */
export async function undoStep(s: Step) {
  if (!done.includes(s)) return;
  done = done.filter((x) => x !== s);
  await s.undo();
  undone.push(s);
}
