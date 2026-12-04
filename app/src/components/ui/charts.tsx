import { useState, type ReactNode } from "react";
import { cn, fmtNum } from "../../lib/utils";

export type Series = { key: string; label: string; color: string };

/** Vertical columns over a shared category axis (months, years…). One or two series, side by side or stacked. */
export function Columns({ data, series, labels, height = 200, stacked = false, fmt = fmtNum, tipTitle }: {
  data: Record<string, any>[]; series: Series[]; labels: string[]; height?: number; stacked?: boolean;
  fmt?: (v: number) => string; tipTitle?: (i: number) => ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = data.map((d) => (stacked ? series.reduce((s, x) => s + Number(d[x.key] || 0), 0) : Math.max(...series.map((x) => Number(d[x.key] || 0)))));
  const max = niceMax(Math.max(1, ...totals));
  const ticks = [0, max / 2, max];
  const n = data.length;
  return (
    <div className="relative" onPointerLeave={() => setHover(null)}>
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-4 text-[12px] text-muted">
          {series.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}
        </div>
      )}
      <div className="flex gap-2" style={{ height }}>
        <div className="flex flex-col justify-between pb-5 text-end text-[10.5px] tabular text-muted" dir="ltr">
          {[...ticks].reverse().map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{compact(t)}</span>)}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
            {ticks.map((t) => <div key={t} className={cn("border-t", t === 0 ? "border-border-strong" : "border-dashed border-border")} />)}
          </div>
          <div className="absolute inset-x-0 top-0 bottom-5 flex items-end" dir="ltr">
            {data.map((d, i) => (
              <div key={i} className={cn("relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-sm px-1", hover === i && "bg-surface-2")}
                onPointerEnter={() => setHover(i)}>
                {stacked ? (
                  <div className="flex w-3/5 max-w-7 flex-col-reverse gap-[2px]" style={{ height: `${(totals[i] / max) * 100}%` }}>
                    {series.map((s, k) => {
                      const v = Number(d[s.key] || 0);
                      return v > 0 ? <div key={s.key} className={cn("u-grow-y min-h-[2px]", k === series.length - 1 || !series.slice(k + 1).some((x) => Number(d[x.key] || 0) > 0) ? "rounded-t-[4px]" : "")}
                        style={{ flexGrow: v, flexBasis: 0, background: s.color }} /> : null;
                    })}
                  </div>
                ) : series.map((s) => {
                  const v = Number(d[s.key] || 0);
                  return <div key={s.key} className="u-grow-y w-full max-w-4 rounded-t-[4px]" style={{ height: v ? `max(2px, ${(v / max) * 100}%)` : 0, background: s.color }} />;
                })}
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex h-5 items-end" dir="ltr">
            {labels.map((l, i) => <span key={i} className={cn("flex-1 truncate text-center text-[10.5px]", hover === i ? "font-semibold text-fg" : "text-muted")}>{n > 8 && i % 2 && hover !== i ? "" : l}</span>)}
          </div>
          {hover !== null && (
            <div className="pointer-events-none absolute z-10 min-w-36 rounded-lg border border-border bg-surface px-3 py-2 text-[12px] shadow-lg"
              style={{ bottom: "calc(100% - 8px)", left: `${((hover + 0.5) / n) * 100}%`, transform: "translateX(-50%)" }}>
              <div className="mb-1 font-semibold">{tipTitle ? tipTitle(hover) : labels[hover]}</div>
              {series.map((s) => (
                <div key={s.key} className="flex items-center gap-2">
                  <span className="size-2 rounded-sm" style={{ background: s.color }} /><span className="flex-1 text-muted">{s.label}</span>
                  <b className="tabular" dir="ltr">{fmt(Number(data[hover][s.key] || 0))}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Horizontal bars for a short ranked list. */
export function Bars({ rows, color = "var(--accent)" }: { rows: { label: string; n: number }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="group grid grid-cols-[minmax(0,7rem)_1fr_2.5rem] items-center gap-3 text-[12.5px]" title={`${r.label}: ${r.n}`}>
          <span className="truncate text-muted group-hover:text-fg">{r.label}</span>
          <div className="h-2.5 rounded-full bg-surface-2"><div className="u-grow-x h-full rounded-full" style={{ width: `${(r.n / max) * 100}%`, background: color }} /></div>
          <span className="tabular text-end font-medium">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
function compact(v: number) {
  if (v >= 1e9) return `${+(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(1)}K`;
  return String(+v.toFixed(1));
}
