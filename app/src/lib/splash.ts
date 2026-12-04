/** Splash: stays at least 1.5 s, fades out after the first render and fonts are ready. */
const started = performance.now();
export function hideSplash() {
  const el = document.getElementById("splash");
  if (!el || el.dataset.hiding) return;
  el.dataset.hiding = "1";
  const wait = Math.max(0, 1500 - (performance.now() - started));
  void (document.fonts?.ready ?? Promise.resolve()).then(() => {
    setTimeout(() => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 400);
    }, wait);
  });
}

