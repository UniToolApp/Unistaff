import { useEffect, useState } from "react";

/** Hash routing: #/page/id/extra */
export function parse(): string[] {
  const h = window.location.hash.replace(/^#\/?/, "");
  return h ? h.split("/").map(decodeURIComponent) : ["dashboard"];
}

export function navigate(...parts: (string | number)[]) {
  const h = "#/" + parts.map((p) => encodeURIComponent(String(p))).join("/");
  if (window.location.hash !== h) window.location.hash = h;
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
