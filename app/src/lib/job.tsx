import { X } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useToast } from "../components/ui/toast";
import { api, call, EngineError, type Job } from "./engine";
import { useTopLayer } from "./toplayer";
import { downloadData, openPath, saveTarget } from "./files";
import { errorText, useI18n, type Key } from "./i18n";

interface Ctx {
  current: Job | null;
  /** Start a job (the method returns a Job) and wait for its result. */
  run: <T = any>(start: Promise<Job>) => Promise<T>;
  /** Export flow: ask where to save (desktop) or download (browser). */
  exportFile: (o: { method: string; params: Record<string, unknown>; name: string; ext: "xlsx" | "pdf" | "zip" }) => Promise<void>;
}
const C = createContext<Ctx>(null!);
const MIME = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf", zip: "application/zip" };

export function JobProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<Job | null>(null);
  const toast = useToast();
  const { t } = useI18n();
  const run = useCallback(async <T,>(start: Promise<Job>): Promise<T> => {
    let job = await start;
    setCurrent(job);
    try {
      while (job.status === "running") {
        await new Promise((r) => setTimeout(r, 220));
        job = await api.job(job.id);
        setCurrent(job);
      }
    } finally {
      setTimeout(() => setCurrent((c) => (c?.id === job.id ? null : c)), 450);
    }
    if (job.status !== "done") throw new EngineError(job.error?.code ?? "internal", job.error?.message ?? "", job.error?.data);
    return job.result as T;
  }, []);
  const exportFile = useCallback(async ({ method, params, name, ext }: { method: string; params: Record<string, unknown>; name: string; ext: "xlsx" | "pdf" | "zip" }) => {
    const target = await saveTarget(`${name}.${ext}`, ext);
    if (target === false) return;
    try {
      const res = await run<{ path?: string; data?: string }>(call<Job>(method, { ...params, path: target ?? undefined }));
      if (res.data) downloadData(`${name}.${ext}`, res.data, MIME[ext]);
      toast.success(t("c.exported"), res.path ? { action: { label: t("a.openFile"), run: () => void openPath(res.path!) } } : undefined);
    } catch (e: any) {
      if (e?.code !== "cancelled") toast.error(errorText(t, e), e?.data && typeof e.data === "string" ? e.data : undefined);
    }
  }, [run, toast, t]);
  return (
    <C.Provider value={{ current, run, exportFile }}>
      {children}
      <JobBar job={current} />
    </C.Provider>
  );
}
export const useJob = () => useContext(C);

function JobBar({ job }: { job: Job | null }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  useTopLayer(box, !!job, job?.id);
  if (!job) return null;
  const pct = job.total ? Math.min(100, Math.round((job.done / job.total) * 100)) : null;
  const elapsed = Date.now() / 1000 - job.started;
  const left = pct && pct > 3 && pct < 100 ? Math.max(1, Math.round((elapsed / pct) * (100 - pct))) : null;
  const label = (`job.${job.kind}` as Key);
  return (
    <div ref={box} popover="manual" className="u-layer pointer-events-none fixed inset-x-0 top-16 z-[8500] w-auto justify-center [&:popover-open]:flex">
      <div className="u-rise pointer-events-auto flex min-w-[280px] items-center gap-3 rounded-full border border-border bg-surface py-1.5 pe-1.5 ps-4 shadow-xl">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3 text-[12.5px]">
            <span className="font-medium">{t(label)}{job.message === "verify" ? " · " + t("upd.verifying") : ""}</span>
            <span className="tabular text-muted" dir="ltr">{pct !== null ? `${pct}%` : ""}{left ? ` · ${t("c.leftTime", { t: left > 90 ? t("c.minutes", { n: Math.round(left / 60) }) : t("c.seconds", { n: left }) })}` : ""}</span>
          </div>
          <div className="u-shimmer-bar mt-1 h-[3px] overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct ?? 30}%` }} />
          </div>
        </div>
        {job.status === "running" && (
          <button aria-label={t("job.cancel")} title={t("job.cancel")} className="u-press grid size-7 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
            onClick={() => void api.cancelJob(job.id)}><X className="size-4" /></button>
        )}
      </div>
    </div>
  );
}
