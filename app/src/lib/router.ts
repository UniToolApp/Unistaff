import { useEffect, useState } from "react";

/** Hash routing: #/page/id/extra */
export function parse(): string[] {
  const h = window.location.hash.replace(/^#\/?/, "");
  try { return h ? h.split("/").map(decodeURIComponent) : ["dashboard"]; } catch { return ["dashboard"]; }
}

export function navigate(...parts: (string | number)[]) {
  const h = "#/" + parts.map((p) => encodeURIComponent(String(p))).join("/");
  if (window.location.hash !== h) window.location.hash = h;
}

/** Go to an address made by ``recordHref``. */
export const openHref = (href: string) => { if (window.location.hash !== href) window.location.hash = href; };

/** Drop the record's number from the address when its window closes, so the same link opens it again. */
export function leaveRecord() {
  const r = parse();
  if (r.length > 1 && /^\d+$/.test(r[r.length - 1])) window.location.replace("#/" + r.slice(0, -1).map(encodeURIComponent).join("/"));
}

export function useRoute(): string[] {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => setR(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return r;
}

export const back = () => window.history.back();
export const forward = () => window.history.forward();
