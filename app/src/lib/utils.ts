import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const fmtNum = (v: unknown) => (v === null || v === undefined || v === "" ? "" : nf.format(Number(v)));
export const fmtNum2 = (v: unknown) => (v === null || v === undefined || v === "" ? "" : nf2.format(Number(v)));

export function fmtDate(v: string | null | undefined, lang: string) {
  if (!v) return "";
  const d = new Date(v.length <= 10 ? v + "T00:00:00" : v);
  if (isNaN(+d)) return v;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { year: "numeric", month: "short", day: "numeric" }).format(d);
}
export function fmtDateTime(v: string | null | undefined, lang: string) {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(+d)) return v;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(d);
}
export function fmtMonth(v: string, lang: string) {
  const d = new Date(v + "-01T00:00:00");
  if (isNaN(+d)) return v;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { year: "numeric", month: "long" }).format(d);
}
/** A date as YYYY-MM-DD on this computer's clock (toISOString is UTC: yesterday until 3 a.m. in Baghdad). */
export const isoDate = (d: Date) => `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => isoDate(new Date());
export const thisMonth = () => today().slice(0, 7);
/** True for a YYYY-MM-DD that exists in the calendar. */
export function validDate(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return !!m && Number(m[1]) >= 1900 && isoDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) === s;
}
/** A value of the salary log: amounts as numbers, shifts by name. */
export const logVal = (field: string, v: unknown, to: (v: unknown) => string) =>
  v === null || v === undefined || v === "" ? "—" : /salary/.test(field) ? fmtNum(v) : to(v);
export function shiftMonth(m: string, by: number) {
  const [y, mm] = m.split("-").map(Number);
  const d = new Date(y, mm - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function daysBetween(a: string, b: string) {
  return Math.round((+new Date(b + "T00:00:00") - +new Date(a + "T00:00:00")) / 86400000);
}
export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
/** Zoom of the interface (text size) as a factor. */
export const uiZoom = () => parseFloat(getComputedStyle(document.documentElement).zoom || "1") || 1;
export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t = 0;
  return (...a: A) => { clearTimeout(t); t = window.setTimeout(() => fn(...a), ms); };
}
export const reducedMotion = () =>
  document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
