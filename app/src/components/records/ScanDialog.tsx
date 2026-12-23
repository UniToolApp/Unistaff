import { Layers, RefreshCw, RotateCw, ScanLine, Trash } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSortable } from "../../lib/arrange";
import { api, call, EngineError, type Job } from "../../lib/engine";
import type { Picked } from "../../lib/files";
import { errorText, useI18n } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Field, Segmented } from "../ui/controls";
import { Dialog } from "../ui/dialog";
import { Input } from "../ui/input";
import { Select } from "../ui/select";
import { useToast } from "../ui/toast";

type Page = { id: string; thumb: string; rotate: number };
type Device = { id: string; name: string };
const PREF = "unistaff.scan";

/** In-app scanning: our own window, no system dialog. Pages can be rotated, reordered and removed, then saved as one PDF. */
export function ScanDialog({ open, onClose, onDone, name: defName = "", photo = false }: {
  open: boolean; onClose: () => void; onDone: (f: Picked) => void | Promise<void>; name?: string; photo?: boolean;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const saved = JSON.parse(localStorage.getItem(PREF) || "{}");
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [device, setDevice] = useState<string | null>(saved.device ?? null);
  const [source, setSource] = useState<"flatbed" | "feeder">(saved.source ?? "flatbed");
  const [mode, setMode] = useState<"color" | "gray" | "bw">(saved.mode ?? "color");
  const [dpi, setDpi] = useState<string>(String(saved.dpi ?? 200));
  const [pages, setPages] = useState<Page[]>([]);
  const [name, setName] = useState(defName);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cancelled = useRef(false);

  const find = useCallback(async () => {
    setDevices(null); setErr(null);
    try {
      const d = await call<Device[]>("scan.devices");
      setDevices(d);
      setDevice((cur) => (cur && d.some((x) => x.id === cur) ? cur : d[0]?.id ?? null));
    } catch (e) { setDevices([]); setErr(errorText(t, e)); }
  }, [t]);
  useEffect(() => { if (open) { cancelled.current = false; setName(defName); void find(); } }, [open]); // eslint-disable-line
  useEffect(() => { localStorage.setItem(PREF, JSON.stringify({ device, source, mode, dpi: Number(dpi) })); }, [device, source, mode, dpi]);

  const scan = async () => {
    if (!device) return;
    setScanning(true); setErr(null);
    try {
      let job = await call<Job>("scan.acquire", { device, dpi: Number(dpi), mode, source });
      while (job.status === "running") {
        await new Promise((r) => setTimeout(r, 300));
        job = await api.job(job.id);
      }
      if (job.status !== "done") throw new EngineError(job.error?.code ?? "scan_failed", job.error?.message ?? "", job.error?.data);
      if (cancelled.current) { void call("scan.discard", { ids: (job.result as any).pages.map((p: any) => p.id) }); return; }
      const got: Page[] = (job.result as any).pages.map((p: any) => ({ id: p.id, thumb: p.thumb, rotate: 0 }));
      if (photo) {
        if (pages.length) void call("scan.discard", { ids: pages.map((p) => p.id) });
        setPages(got.slice(0, 1));
      } else setPages((ps) => [...ps, ...got]);
    } catch (e) { setErr(errorText(t, e)); } finally { setScanning(false); }
  };

  const close = () => {
    cancelled.current = true;
    if (pages.length) void call("scan.discard", { ids: pages.map((p) => p.id) });
    setPages([]); setErr(null);
    onClose();
  };
  const save = async () => {
    setSaving(true);
    try {
      const f = await call<{ name: string; data: string }>("scan.build", { pages: pages.map((p) => ({ id: p.id, rotate: p.rotate })), name: name.trim() || t("scan.defaultName"), format: photo ? "jpg" : "pdf" });
      setPages([]);
      await onDone({ name: f.name, data: f.data } as Picked);
      onClose();
    } catch (e) { toast.error(errorText(t, e)); } finally { setSaving(false); }
  };

  const sort = useSortable((from, to) => setPages((ps) => {
    const a = ps.findIndex((p) => p.id === from), b = ps.findIndex((p) => p.id === to);
    if (a < 0 || b < 0) return ps;
    const n = [...ps]; const [x] = n.splice(a, 1); n.splice(b, 0, x); return n;
  }));

  const none = devices !== null && devices.length === 0;
  return (
    <Dialog open={open} onClose={close} width={photo ? 760 : 980} title={photo ? t("scan.photoTitle") : t("scan.title")} bodyClass="p-0"
      footer={<>
        <span className="me-auto text-[12px] text-muted">{pages.length ? t("scan.pages", { n: pages.length }) : t("scan.hint")}</span>
        <Button onClick={close}>{t("a.cancel")}</Button>
        <Button variant="primary" disabled={!pages.length || scanning} loading={saving} onClick={() => void save()}>{photo ? t("scan.usePhoto") : t("scan.save")}</Button>
      </>}>
      <div className="grid min-h-[460px] md:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4 border-b border-border bg-surface-2/40 p-5 md:border-b-0 md:border-e">
          <Field label={t("scan.device")}>
            <div className="flex gap-1.5">
              <div className="min-w-0 flex-1">
                <Select value={device} onChange={setDevice} disabled={!devices?.length} placeholder={devices === null ? t("scan.searching") : t("scan.noDevice")}
                  options={(devices ?? []).map((d) => ({ value: d.id, label: d.name }))} />
              </div>
              <Button size="icon" variant="ghost" aria-label={t("a.refresh")} title={t("a.refresh")} onClick={() => void find()}><RefreshCw className={cn(devices === null && "animate-spin")} /></Button>
            </div>
          </Field>
          {!photo && (
            <Field label={t("scan.source")}>
              <Segmented value={source} onChange={setSource} className="w-full" options={[{ value: "flatbed", label: t("scan.flatbed") }, { value: "feeder", label: t("scan.feeder"), icon: <Layers /> }]} />
            </Field>
          )}
          <Field label={t("scan.mode")}>
            <Segmented value={mode} onChange={setMode} className="w-full" options={[{ value: "color", label: t("scan.color") }, { value: "gray", label: t("scan.gray") }, { value: "bw", label: t("scan.bw") }]} />
          </Field>
          <Field label={t("scan.dpi")}>
            <Segmented value={dpi} onChange={setDpi} className="w-full" options={["150", "200", "300"].map((v) => ({ value: v, label: v }))} />
          </Field>
          {!photo && <Field label={t("scan.fileName")}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("scan.defaultName")} /></Field>}
          <Button variant="primary" className="h-11 w-full text-[14px]" disabled={!device || scanning} onClick={() => void scan()}>
            <ScanLine />{scanning ? t("scan.scanning") : pages.length && !photo ? t("scan.more") : t("scan.start")}
          </Button>
        </aside>
        <section className="relative min-w-0 overflow-y-auto p-5" style={{ maxHeight: "calc(62 * var(--vh))" }}>
          {err && <div className="u-fade mb-4 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">{err}</div>}
          {pages.length === 0 && !scanning ? (
            <div className="grid h-full min-h-[380px] place-items-center text-center">
              <div>
                <div className="u-scan-idle mx-auto mb-5 h-36 w-28 rounded-md border-2 border-dashed border-border-strong" />
                <div className="text-[14px] font-semibold">{none ? t("scan.noDevice") : t("scan.emptyTitle")}</div>
                <p className="mx-auto mt-1 max-w-xs text-[12.5px] text-muted">{none ? t("scan.noDeviceText") : t("scan.emptyText")}</p>
              </div>
            </div>
          ) : (
            <div className={cn("grid gap-4", photo ? "grid-cols-1 justify-items-center" : "grid-cols-[repeat(auto-fill,minmax(150px,1fr))]")}>
              {pages.map((p, i) => (
                <figure key={p.id} data-sort-id={p.id} data-sort-group="scan-pages" onPointerDown={photo ? undefined : sort.start(p.id, "scan-pages")}
                  className="u-fade-up group relative cursor-grab select-none rounded-lg border border-border bg-surface p-2 shadow-sm">
                  <div className={cn("grid place-items-center overflow-hidden rounded bg-surface-2", photo ? "size-72" : "aspect-[3/4]")}>
                    <img src={p.thumb} alt="" draggable={false} className="max-h-full max-w-full transition-transform duration-300" style={{ transform: `rotate(${p.rotate}deg)` }} />
                  </div>
                  <figcaption className="mt-1.5 flex items-center gap-1 text-[12px] text-muted">
                    <span className="flex-1 tabular">{photo ? t("scan.preview") : t("scan.page", { n: i + 1 })}</span>
                    <button className="grid size-7 place-items-center rounded hover:bg-surface-2 hover:text-fg" title={t("scan.rotate")} aria-label={t("scan.rotate")}
                      onClick={() => setPages((ps) => ps.map((x) => (x.id === p.id ? { ...x, rotate: (x.rotate + 90) % 360 } : x)))}><RotateCw className="size-4" /></button>
                    <button className="grid size-7 place-items-center rounded hover:bg-danger-soft hover:text-danger" title={t("a.remove")} aria-label={t("a.remove")}
                      onClick={() => { void call("scan.discard", { ids: [p.id] }); setPages((ps) => ps.filter((x) => x.id !== p.id)); }}><Trash className="size-4" /></button>
                  </figcaption>
                </figure>
              ))}
              {scanning && (
                <div className={cn("relative grid place-items-center overflow-hidden rounded-lg border border-accent/40 bg-accent-soft/40", photo ? "size-72" : "aspect-[3/4]")}>
                  <div className="u-scan-beam" />
                  <span className="relative text-[12.5px] font-medium text-accent-strong">{t("scan.scanning")}</span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </Dialog>
  );
}
