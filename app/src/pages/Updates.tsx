import { CircleArrowDown, ExternalLink, RefreshCw, Rocket } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, PageHeader } from "../components/ui/card";
import { Switch } from "../components/ui/controls";
import { EmptyState, SkeletonRows } from "../components/ui/misc";
import { useToast } from "../components/ui/toast";
import { call, isTauri } from "../lib/engine";
import { openExternal } from "../lib/files";
import { errorText, useI18n } from "../lib/i18n";
import { useJob } from "../lib/job";
import { AUTO, autoEnabled, setUpdateState } from "../lib/updates";
import { fmtDate } from "../lib/utils";

export default function Updates() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const job = useJob();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<any>(null);
  const [checking, setChecking] = useState(false);
  const [auto, setAuto] = useState(autoEnabled());
  const [ready, setReady] = useState<{ file: string; version: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const check = async (force: boolean) => {
    setChecking(true); setErr(null);
    try {
      const r: any = await call("updates.check", { force });
      setData(r);
      setUpdateState({ available: r.available, version: r.latest?.version });
      localStorage.setItem("unistaff.updates.last", String(Date.now()));
      localStorage.setItem("unistaff.updates.last.v", JSON.stringify({ available: r.available, version: r.latest?.version }));
    } catch (e) { setErr(e); } finally { setChecking(false); }
  };
  useEffect(() => { void check(false); }, []);
  const download = async (version: string) => {
    try { setReady(await job.run(call("updates.download", { version }))); } catch (e) { toast.error(errorText(t, e)); }
  };
  const install = async () => {
    if (!ready) return;
    if (!isTauri) { toast.info(t("upd.desktopOnly")); return; }
    setBusy(true);
    try { const { invoke } = await import("@tauri-apps/api/core"); await invoke("install_update", { fileName: ready.file }); }
    catch (e) { toast.error(errorText(t, e)); setBusy(false); }
  };
  const latest = data?.latest;
  return (
    <>
      <PageHeader title={t("upd.title")} subtitle={t("upd.sub")}
        actions={<><Button onClick={() => void openExternal(data?.page ?? "https://github.com/iraqi-man1/unistaff/releases")}><ExternalLink />{t("upd.page")}</Button>
          <Button variant="primary" loading={checking} onClick={() => void check(true)}><RefreshCw />{checking ? t("upd.checking") : t("upd.check")}</Button></>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="p-6">
            {!data && checking ? <SkeletonRows rows={2} /> : err ? (
              <EmptyState small title={errorText(t, err)} action={<Button onClick={() => void check(true)}>{t("upd.check")}</Button>} />
            ) : data && (
              <div className="flex flex-wrap items-center gap-5">
                <div className={data.available ? "grid size-12 place-items-center rounded-xl bg-accent-soft text-accent-strong" : "grid size-12 place-items-center rounded-xl bg-success-soft text-success"}>
                  {data.available ? <CircleArrowDown className="size-6" /> : <Rocket className="size-6" />}
                </div>
                <div className="flex-1">
                  <div className="text-[17px] font-semibold">{data.available ? t("upd.available", { v: latest.version }) : t("upd.upToDate")}</div>
                  <div className="text-[12.5px] text-muted">{t("upd.current")}: <span dir="ltr">{data.current}</span></div>
                </div>
                {data.available && !ready && <Button variant="primary" size="lg" onClick={() => void download(latest.version)}><CircleArrowDown />{t("upd.download")}</Button>}
                {ready && <Button variant="primary" size="lg" loading={busy} onClick={install}><Rocket />{t("upd.install")}</Button>}
              </div>
            )}
          </Card>
          {data?.releases?.length ? (
            <Card>
              <CardHeader title={t("upd.releases")} />
              <ol className="divide-y divide-border">
                {data.releases.map((r: any) => (
                  <li key={r.tag} className="px-6 py-4">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <span className="font-semibold" dir="ltr">v{r.version}</span>
                      {r.tag === latest?.tag && <Badge tone="accent">{t("upd.latest")}</Badge>}
                      {r.version === data.current && <Badge tone="success" dot>{t("upd.installed")}</Badge>}
                      <span className="ms-auto text-[12px] text-muted">{r.date ? fmtDate(r.date, lang) : ""}</span>
                    </div>
                    {r.notes && <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-muted" dir="auto">{r.notes}</div>}
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}
        </div>
        <Card className="h-fit p-5">
          <Switch checked={auto} onChange={(v) => { setAuto(v); localStorage.setItem(AUTO, v ? "1" : "0"); }} label={t("upd.auto")} hint={t("upd.autoHint")} />
        </Card>
      </div>
    </>
  );
}
