import { ArchiveRestore, DatabaseBackup, Eye, EyeOff, FolderOpen, GripVertical, Plus, RotateCcw, Save, Trash } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/ui/button";
import { Card, CardHeader, PageHeader } from "../components/ui/card";
import { Field, Segmented, Switch } from "../components/ui/controls";
import { useConfirm } from "../components/ui/dialog";
import { Input, Textarea } from "../components/ui/input";
import { EmptyState, SkeletonRows } from "../components/ui/misc";
import { Select } from "../components/ui/select";
import { useToast } from "../components/ui/toast";
import { useSortable } from "../lib/arrange";
import { api, call } from "../lib/engine";
import { openPath, pickFiles } from "../lib/files";
import { errorText, useI18n, type Key, type Lang } from "../lib/i18n";
import { useJob } from "../lib/job";
import { useNav, type NavPosition, type NavSize } from "../lib/navprefs";
import { notifyEnabled, sendNotification, setNotifyEnabled } from "../lib/notify";
import { GROUPS, PAGES } from "../lib/pages";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useTheme, type Accent, type Backdrop, type Density, type Motion, type NavTone, type Theme } from "../lib/theme";
import { useAsync } from "../lib/useAsync";
import { resetSuggestions } from "../components/records/fields";
import { cn, fmtBytes, fmtDateTime, today } from "../lib/utils";

type Sec = "appearance" | "nav" | "language" | "security" | "data" | "lists" | "rules" | "templates" | "about";

export default function Settings({ route }: { route: string[] }) {
  const { t } = useI18n();
  const { can } = useSession();
  const admin = can("admin", "write");
  const secs: { id: Sec; label: Key }[] = [
    { id: "appearance", label: "set.appearance" }, { id: "nav", label: "set.nav" }, { id: "language", label: "set.language" },
    { id: "security", label: "set.security" },
    ...(can("admin") ? [{ id: "data" as Sec, label: "set.data" as Key }] : []),
    ...(can("hr", "write") ? [{ id: "lists" as Sec, label: "list.title" as Key }] : []),
    ...(admin ? [{ id: "rules" as Sec, label: "set.rules" as Key }, { id: "templates" as Sec, label: "set.templates" as Key }] : []),
    { id: "about", label: "set.about" },
  ];
  const sec = secs.find((s) => s.id === route[1])?.id ?? "appearance";
  return (
    <>
      <PageHeader title={t("set.title")} subtitle={t("set.sub")} />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-6 lg:h-fit lg:flex-col">
          {secs.map((s) => (
            <button key={s.id} onClick={() => navigate("settings", s.id)}
              className={cn("shrink-0 rounded-md px-3 py-2 text-start text-[13.5px] transition-colors", s.id === sec ? "bg-accent-soft font-semibold text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-fg")}>{t(s.label)}</button>
          ))}
        </nav>
        <div key={sec} className="u-fade min-w-0 space-y-5">
          {sec === "appearance" && <Appearance />}
          {sec === "nav" && <NavSettings />}
          {sec === "language" && <Language />}
          {sec === "data" && <Data />}
          {sec === "rules" && <Rules />}
          {sec === "lists" && <Lists />}
          {sec === "security" && <Security />}
          {sec === "templates" && <Templates />}
          {sec === "about" && <About />}
        </div>
      </div>
    </>
  );
}

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 last:border-0">
      <div className="min-w-48 flex-1"><div className="text-[13.5px] font-medium">{label}</div>{hint && <div className="text-[12px] text-muted">{hint}</div>}</div>
      <div>{children}</div>
    </div>
  );
}

function Appearance() {
  const { t } = useI18n();
  const { look, set, reset } = useTheme();
  const accents: { v: Accent; c: string }[] = [{ v: "green", c: "#2e7d57" }, { v: "blue", c: "#2563eb" }, { v: "orange", c: "#c2410c" }, { v: "graphite", c: "#475569" }];
  return (
    <Card>
      <CardHeader title={t("set.appearance")} actions={<Button size="sm" variant="ghost" onClick={reset}><RotateCcw />{t("set.resetSection")}</Button>} />
      <Row label={t("set.theme")}><Segmented<Theme> value={look.theme} onChange={(v) => set({ theme: v })} options={[{ value: "light", label: t("set.light") }, { value: "dark", label: t("set.dark") }, { value: "system", label: t("set.system") }]} /></Row>
      <Row label={t("set.accent")}>
        <div className="flex gap-2">
          {accents.map((a) => (
            <button key={a.v} aria-label={t(`set.${a.v}` as Key)} title={t(`set.${a.v}` as Key)} onClick={() => set({ accent: a.v })}
              className={cn("size-8 rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-110", look.accent === a.v && "ring-2 ring-fg")} style={{ background: a.c }} />
          ))}
        </div>
      </Row>
      <Row label={t("set.navTone")}><Segmented<NavTone> value={look.navTone} onChange={(v) => set({ navTone: v })} options={[{ value: "dark", label: t("set.navDark") }, { value: "light", label: t("set.navLight") }, { value: "accent", label: t("set.navAccent") }]} /></Row>
      <Row label={t("set.backdrop")}><Segmented<Backdrop> value={look.backdrop} onChange={(v) => set({ backdrop: v })} options={[{ value: "none", label: t("set.bdNone") }, { value: "paper", label: t("set.bdPaper") }, { value: "dots", label: t("set.bdDots") }, { value: "gradient", label: t("set.bdGradient") }]} /></Row>
      <Row label={t("set.density")}><Segmented<Density> value={look.density} onChange={(v) => set({ density: v })} options={[{ value: "comfortable", label: t("set.comfortable") }, { value: "medium", label: t("set.medium") }, { value: "compact", label: t("set.compact") }]} /></Row>
      <Row label={t("set.textSize")} hint="Ctrl + / Ctrl − / Ctrl 0">
        <div className="flex items-center gap-3">
          <input type="range" min={80} max={140} step={5} value={look.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} className="w-48 accent-[var(--accent)]" />
          <span className="w-12 text-[12.5px] tabular text-muted" dir="ltr">{look.zoom}%</span>
        </div>
      </Row>
      <Row label={t("set.motion")}><Segmented<Motion> value={look.motion} onChange={(v) => set({ motion: v })} options={[{ value: "system", label: t("set.motionSystem") }, { value: "reduce", label: t("set.motionReduce") }]} /></Row>
    </Card>
  );
}

function NavSettings() {
  const { t, lang } = useI18n();
  const nav = useNav();
  const { prefs } = nav;
  const rtl = lang === "ar";
  const sort = useSortable((from, to) => {
    const g = GROUPS.find((x) => prefs.order[x].includes(from));
    if (g && prefs.order[g].includes(to)) nav.moveItem(g, from, to);
  });
  const side = prefs.position === "start" || prefs.position === "end";
  // physical edge for the preview: in RTL "start" is the right edge
  const edge = (p: NavPosition) => (p === "top" ? "top" : p === "bottom" ? "bottom" : (p === "start") === rtl ? "right" : "left");
  const toPos = (e: "top" | "bottom" | "left" | "right"): NavPosition => (e === "top" ? "top" : e === "bottom" ? "bottom" : (e === "right") === rtl ? "start" : "end");
  const cur = edge(prefs.position);
  const box = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<"top" | "bottom" | "left" | "right" | null>(null);
  const bar: Record<string, string> = { top: "inset-x-2 top-2 h-4", bottom: "bottom-2 left-1/2 h-4 w-1/2 -translate-x-1/2", left: "inset-y-2 left-2 w-10", right: "inset-y-2 right-2 w-10" };
  return (
    <>
      <Card>
        <CardHeader title={t("set.nav")} description={t("set.navHint")} actions={<Button size="sm" variant="ghost" onClick={nav.reset}><RotateCcw />{t("set.resetSection")}</Button>} />
        <div className="p-5">
          <div dir="ltr" ref={box} className="relative mx-auto h-48 max-w-md touch-none select-none rounded-xl border border-border bg-surface-2"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const el = box.current!;
              const pick = (ev: PointerEvent | React.PointerEvent) => {
                const r = el.getBoundingClientRect();
                const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
                const d = { top: y, bottom: 1 - y, left: x, right: 1 - x };
                return Object.entries(d).sort((p, q) => p[1] - q[1])[0][0] as "top" | "bottom" | "left" | "right";
              };
              setGhost(pick(e));
              const mv = (ev: PointerEvent) => setGhost(pick(ev));
              const up = (ev: PointerEvent) => {
                window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up);
                setGhost(null);
                const r = el.getBoundingClientRect();
                if (ev.clientX >= r.left - 40 && ev.clientX <= r.right + 40 && ev.clientY >= r.top - 40 && ev.clientY <= r.bottom + 40) nav.set({ position: toPos(pick(ev)) });
              };
              window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
            }}>
            {ghost && ghost !== cur && <div className={cn("absolute rounded border-2 border-dashed border-accent bg-accent/15", bar[ghost])} />}
            <div className={cn("absolute cursor-grab rounded bg-accent shadow-sm transition-all duration-300", ghost && "opacity-60", bar[cur])} />
            <div className={cn("absolute grid gap-1.5 transition-all duration-300", cur === "top" ? "inset-x-6 bottom-6 top-10" : cur === "bottom" ? "inset-x-6 bottom-10 top-6" : cur === "left" ? "bottom-6 left-16 right-6 top-6" : "bottom-6 left-6 right-16 top-6")}>
              <div className="h-3 w-1/3 rounded bg-border-strong/50" /><div className="rounded bg-surface" />
            </div>
          </div>
        </div>
        <Row label={t("set.position")}>
          <Segmented<NavPosition> value={prefs.position} onChange={(v) => nav.set({ position: v })} options={[
            { value: "top", label: t("set.posTop") }, { value: "start", label: t(rtl ? "set.posStart" : "set.posStartLtr") },
            { value: "end", label: t(rtl ? "set.posEnd" : "set.posEndLtr") }, { value: "bottom", label: t("set.posBottom") }]} />
        </Row>
        <Row label={t("set.size")}>
          <Segmented<NavSize> value={prefs.size} onChange={(v) => nav.set({ size: v })} options={[{ value: "full", label: t("set.sizeFull") }, { value: "icons", label: t("set.sizeIcons") }, { value: "auto", label: t("set.sizeAuto") }]} />
        </Row>
        {side && prefs.size === "full" && (
          <Row label={t("set.width")}>
            <div className="flex items-center gap-3">
              <input type="range" min={180} max={360} step={4} value={prefs.width} onChange={(e) => nav.set({ width: Number(e.target.value) }, false)} className="w-48 accent-[var(--accent)]" />
              <span className="w-12 text-[12.5px] tabular text-muted" dir="ltr">{prefs.width}px</span>
            </div>
          </Row>
        )}
        <Row label={t("set.pinLast")}><Switch checked={prefs.pinLast} onChange={(v) => { nav.set({ pinLast: v }, false); if (!v) nav.setPinned(null); }} /></Row>
        <Row label={t("set.focus")} hint={t("set.focusHint")}><Button onClick={() => nav.setFocus(true)}>{t("set.focus")}</Button></Row>
      </Card>
      <Card>
        <CardHeader title={t("set.order")} description={t("set.orderHint")} />
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g}>
              <div className="mb-1.5 text-[11.5px] font-semibold text-muted">{t(`group.${g}` as Key)}</div>
              <ul className="space-y-1">
                {prefs.order[g].map((id) => {
                  const p = PAGES.find((x) => x.id === id)!;
                  const hidden = prefs.hidden.includes(id);
                  return (
                    <li key={id} data-sort-id={id} data-sort-group={`order-${g}`} onPointerDown={sort.start(id, `order-${g}`)}
                      className={cn("flex cursor-grab touch-none items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] transition-opacity", hidden && "opacity-50")}>
                      <GripVertical className="size-4 text-muted" />
                      <p.icon className="size-4 text-muted" />
                      <span className="flex-1">{t(p.label)}</span>
                      {!p.locked && <button aria-label={t("arrange.hide")} title={t("arrange.hide")} onClick={() => nav.toggleHidden(id)} className="text-muted hover:text-fg">{hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function Security() {
  const { t } = useI18n();
  const toast = useToast();
  const { refresh, can } = useSession();
  const [notify, setNotify] = useState(notifyEnabled());
  const { data: st, setData: setSt } = useAsync<any>(() => call("lock.status"), []);
  const [form, setForm] = useState<null | "set" | "change" | "clear">(null);
  const [cur, setCur] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);
  const done = async (s: any, msg: string) => { setSt(s); setForm(null); setCur(""); setPin(""); setPin2(""); await refresh(); toast.success(msg); };
  const submit = async () => {
    if (form !== "clear" && pin !== pin2) { toast.error(t("lock.mismatch")); return; }
    setBusy(true);
    try {
      if (form === "clear") await done(await call("lock.clear", { current: cur }), t("lock.cleared"));
      else await done(await call("lock.set", { pin, current: form === "change" ? cur : undefined }), t("lock.saved"));
    } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  const pinInput = (v: string, set: (v: string) => void, label: string, auto = false) => (
    <Field label={label}><Input type="password" inputMode="numeric" autoComplete="off" dir="ltr" className="w-40 tracking-[.4em]" autoFocus={auto}
      value={v} onChange={(e) => set(digits(e.target.value))} onKeyDown={(e) => e.key === "Enter" && void submit()} /></Field>
  );
  return (
    <>
      <Card>
        <CardHeader title={t("set.notify")} description={t("set.notifyHint")} />
        <Row label={t("set.notify")}>
          <div className="flex items-center gap-3">
            <Button size="sm" variant="ghost" onClick={() => void sendNotification("UniStaff", t("set.notifyTestText"))}>{t("set.notifyTest")}</Button>
            <Switch checked={notify} onChange={(v) => { setNotify(v); setNotifyEnabled(v); }} />
          </div>
        </Row>
      </Card>
      <Card>
        <CardHeader title={t("lock.title")} description={t("lock.hint")} />
        <Row label={t("lock.state")}>
          {st?.enabled ? (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-success-soft px-2.5 py-1 text-[12px] text-success">{t("lock.on")}</span>
              {can("admin", "write") && <><Button size="sm" onClick={() => setForm("change")}>{t("lock.change")}</Button>
                <Button size="sm" variant="ghost" onClick={() => setForm("clear")}>{t("lock.remove")}</Button></>}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px] text-muted">{t("lock.off")}</span>
              {can("admin", "write") && <Button size="sm" variant="primary" onClick={() => setForm("set")}>{t("lock.setup")}</Button>}
            </div>
          )}
        </Row>
        {st?.enabled && (
          <Row label={t("lock.idle")}>
            <Select value={String(st.idleMinutes)} onChange={async (v) => { try { setSt(await call("lock.settings", { idleMinutes: Number(v) })); await refresh(); } catch (e) { toast.error(errorText(t, e)); } }}
              options={[0, 2, 5, 10, 15, 30, 60].map((m) => ({ value: String(m), label: m ? t("lock.minutes", { n: m }) : t("lock.never") }))} />
          </Row>
        )}
        {form && (
          <div className="u-fade-up flex flex-wrap items-end gap-3 border-t border-border bg-surface-2/40 px-5 py-4">
            {form !== "set" && pinInput(cur, setCur, t("lock.current"), true)}
            {form !== "clear" && <>{pinInput(pin, setPin, t("lock.new"), form === "set")}{pinInput(pin2, setPin2, t("lock.repeat"))}</>}
            <div className="ms-auto flex gap-2">
              <Button onClick={() => setForm(null)}>{t("a.cancel")}</Button>
              <Button variant={form === "clear" ? "danger" : "primary"} loading={busy}
                disabled={form === "clear" ? cur.length < 4 : pin.length < 4 || pin2.length < 4 || (form === "change" && cur.length < 4)}
                onClick={() => void submit()}>{form === "clear" ? t("lock.remove") : t("a.save")}</Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

function Language() {
  const { t, lang, setLang } = useI18n();
  return (
    <Card>
      <CardHeader title={t("set.language")} />
      <Row label={t("c.language")}>
        <Segmented<Lang> value={lang} onChange={setLang} options={[{ value: "ar", label: "العربية" }, { value: "en", label: "English" }]} />
      </Row>
    </Card>
  );
}

function Data() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const job = useJob();
  const session = useSession();
  const { data: info } = useAsync<any>(() => api.info(), []);
  const { data: backups, reload } = useAsync<any[]>(() => call("backup.list"), []);
  const writable = session.can("admin", "write");
  const restore = async (p: { path?: string; data?: string; name?: string }) => {
    if (!(await confirm({ title: t("set.restore"), text: t("set.restoreConfirm"), danger: true, confirm: t("set.restore") }))) return;
    try {
      const r: any = await call("backup.restore", { path: p.path, data: p.data });
      toast.success(t("set.restored"));
      void reload();
      await session.refresh();
      if (r.signedOut) return;
    } catch (e) { toast.error(errorText(t, e)); }
  };
  return (
    <>
      <Card>
        <CardHeader title={t("set.data")} />
        <Row label={t("set.backup")}>
          {writable && <Button variant="primary" onClick={async () => { await job.exportFile({ method: "backup.create", params: {}, name: `UniStaff-${today()}`, ext: "zip" }); void reload(); }}><DatabaseBackup />{t("set.backup")}</Button>}
        </Row>
        <Row label={t("set.restore")}>
          {writable && <Button onClick={async () => { const f = await pickFiles({ multiple: false, extensions: ["zip"] }); if (f[0]) void restore(f[0]); }}><ArchiveRestore />{t("set.restore")}</Button>}
        </Row>
        <Row label={t("set.dataFolder")} hint={info ? <span dir="ltr" className="break-all">{info.dataDir}</span> : null}>
          <Button disabled={!info} onClick={() => void openPath(info.dataDir)}><FolderOpen />{t("a.open")}</Button>
        </Row>
      </Card>
      <Card>
        <CardHeader title={t("set.backups")} />
        {!backups?.length ? <EmptyState small title={t("c.nothing")} /> : (
          <ul className="divide-y divide-border">
            {backups.map((b) => (
              <li key={b.path} className="flex items-center gap-3 px-5 py-2.5 text-[13px]">
                <DatabaseBackup className="size-4 text-muted" />
                <span className="flex-1 truncate" dir="ltr">{b.name}</span>
                <span className="text-[12px] text-muted" dir="ltr">{fmtBytes(b.size)}</span>
                <span className="w-40 text-end text-[12px] text-muted">{fmtDateTime(b.time, lang)}</span>
                {writable && <Button size="sm" variant="ghost" onClick={() => void restore({ path: b.path })}>{t("a.restore")}</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

type RuleField = { path: string[]; label: Key; kind: "num" | "bool" | "money" | "time" | "weekend"; toggle?: string };
const RULE_SECTIONS: { title: Key; fields: RuleField[] }[] = [
  { title: "set.sec.payroll", fields: [
    { path: ["payroll", "maritalAllowance"], label: "set.r.maritalAllowance", kind: "money", toggle: "marital" },
    { path: ["payroll", "childAllowance"], label: "set.r.childAllowance", kind: "money", toggle: "children" },
    { path: ["payroll", "maxChildren"], label: "set.r.maxChildren", kind: "num", toggle: "children" },
    { path: ["payroll", "retirementPct"], label: "set.r.retirementPct", kind: "num", toggle: "retirement" },
    { path: ["payroll", "taxPct"], label: "set.r.taxPct", kind: "num", toggle: "tax" },
    { path: ["payroll", "eveningAnyDegree"], label: "set.r.eveningAnyDegree", kind: "bool" }, { path: ["payroll", "eveningPct"], label: "set.r.eveningPct", kind: "num" },
    { path: ["payroll", "eveningAllowances"], label: "set.r.eveningAllowances", kind: "bool" }, { path: ["payroll", "eveningRetirement"], label: "set.r.eveningRetirement", kind: "bool" },
    { path: ["payroll", "workHoursPerDay"], label: "set.r.workHoursPerDay", kind: "num" }, { path: ["payroll", "dayBase"], label: "set.r.dayBase", kind: "num" },
    { path: ["payroll", "deductApprovedAbsence"], label: "set.r.deductApprovedAbsence", kind: "bool" }, { path: ["payroll", "deductLate"], label: "set.r.deductLate", kind: "bool" },
  ] },
  { title: "set.sec.leave", fields: [
    { path: ["leave", "ordinaryPerYear"], label: "set.r.ordinaryPerYear", kind: "num" }, { path: ["leave", "ordinaryMaxBalance"], label: "set.r.ordinaryMaxBalance", kind: "num" },
    { path: ["leave", "sickPerYear"], label: "set.r.sickPerYear", kind: "num" }, { path: ["leave", "specialPerYear"], label: "set.r.specialPerYear", kind: "num" },
    { path: ["leave", "unpaidDeducts"], label: "set.r.unpaidDeducts", kind: "bool" },
  ] },
  { title: "set.sec.attendance", fields: [
    { path: ["attendance", "morningStart"], label: "set.r.morningStart", kind: "time" }, { path: ["attendance", "eveningStart"], label: "set.r.eveningStart", kind: "time" },
    { path: ["attendance", "graceMinutes"], label: "set.r.graceMinutes", kind: "num" }, { path: ["attendance", "absentAfterMinutes"], label: "set.r.absentAfterMinutes", kind: "num" },
    { path: ["attendance", "weekend"], label: "set.r.weekend", kind: "weekend" }, { path: ["attendance", "noPunchIsAbsent"], label: "set.r.noPunchIsAbsent", kind: "bool" },
  ] },
  { title: "set.sec.career", fields: [
    { path: ["career", "bonusYears"], label: "set.r.bonusYears", kind: "num" }, { path: ["career", "thanksMonths"], label: "set.r.thanksMonths", kind: "num" },
    { path: ["career", "maxStage"], label: "set.r.maxStage", kind: "num" }, { path: ["career", "retirementAge"], label: "set.r.retirementAge", kind: "num" },
  ] },
  { title: "set.sec.alerts", fields: [
    { path: ["alerts", "promotionDays"], label: "set.r.promotionDays", kind: "num" }, { path: ["alerts", "contractDays"], label: "set.r.contractDays", kind: "num" },
    { path: ["alerts", "assignmentDays"], label: "set.r.assignmentDays", kind: "num" }, { path: ["alerts", "retirementDays"], label: "set.r.retirementDays", kind: "num" },
    { path: ["alerts", "paperDays"], label: "set.r.paperDays", kind: "num" }, { path: ["alerts", "payrollDay"], label: "set.r.payrollDay", kind: "num" },
  ] },
];

function Rules() {
  const { t, to } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const session = useSession();
  const { data, loading, setData } = useAsync<any>(() => call("rules.get"), []);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const get = (p: string[]) => p.reduce((o, k) => o?.[k], data);
  const put = (p: string[], v: any) => {
    setDirty(true);
    setData((d: any) => {
      const n = structuredClone(d);
      let o = n;
      for (const k of p.slice(0, -1)) o = o[k];
      o[p[p.length - 1]] = v;
      return n;
    });
  };
  const save = async () => {
    setBusy(true);
    // the forms follow some rules (the evening shift for every degree), so they are read again
    try { setData(await call("rules.save", { rules: data })); setDirty(false); toast.success(t("set.rulesSaved")); void session.refresh(); } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  const resetSec = async (sec: string) => {
    if (!(await confirm({ title: t("set.resetSection"), confirm: t("a.reset") }))) return;
    // only this section: changes not saved yet in the others stay on the page
    try { const r = await call("rules.reset", { section: sec }); setData((d: any) => ({ ...d, [sec]: r[sec] })); void session.refresh(); toast.success(t("set.rulesSaved")); } catch (e) { toast.error(errorText(t, e)); }
  };
  const num = (p: string[], money = false) => (
    <Input type="number" step="any" min={0} dir="ltr" className={money ? "w-36" : "w-24"} value={get(p) ?? ""} onChange={(e) => put(p, e.target.value === "" ? 0 : Number(e.target.value))} />
  );
  const on = (k: string) => data?.payroll?.enabled?.[k] !== false;
  const onSwitch = (k: string) => (
    <span className="flex items-center gap-2 text-[12px] text-muted" title={t("set.ruleActive")}>
      <Switch checked={on(k)} onChange={(v) => put(["payroll", "enabled", k], v)} />
    </span>
  );
  const gated = (k: string | undefined, node: ReactNode) => !k ? node : (
    <div className="flex items-center gap-3">
      <div className={cn("transition-opacity", !on(k) && "pointer-events-none opacity-40")}>{node}</div>
      {onSwitch(k)}
    </div>
  );
  if (loading && !data) return <SkeletonRows />;
  return (
    <>
      <div className="sticky top-0 z-10 -mx-1 flex items-center gap-3 rounded-lg border border-border bg-surface/90 px-4 py-2.5 backdrop-blur">
        <span className="flex-1 text-[12.5px] text-muted">{t("set.rulesHint")}</span>
        <Button variant="primary" loading={busy} disabled={!dirty} onClick={save}><Save />{t("a.save")}</Button>
      </div>
      <Card>
        <CardHeader title={t("set.org")} />
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          {(["parent", "name", "department"] as const).map((k) => (
            <Field key={k} label={t(k === "parent" ? "set.orgParent" : k === "name" ? "set.orgName" : "set.orgDept")}>
              <Input value={data.org?.[k] ?? ""} onChange={(e) => put(["org", k], e.target.value)} />
            </Field>
          ))}
        </div>
      </Card>
      {RULE_SECTIONS.map((s) => (
        <Card key={s.title}>
          <CardHeader title={t(s.title)} actions={<Button size="sm" variant="ghost" onClick={() => void resetSec(s.fields[0].path[0])}><RotateCcw />{t("set.resetSection")}</Button>} />
          {s.fields.map((f) => (
            <Row key={f.path.join(".")} label={t(f.label)}>
              {f.kind === "bool" ? <Switch checked={!!get(f.path)} onChange={(v) => put(f.path, v)} />
                : f.kind === "time" ? <Input type="time" dir="ltr" className="w-32" value={get(f.path) ?? ""} onChange={(e) => put(f.path, e.target.value)} />
                : f.kind === "weekend" ? <Weekend value={get(f.path) ?? []} onChange={(v) => put(f.path, v)} />
                : gated(f.toggle, num(f.path, f.kind === "money"))}
            </Row>
          ))}
          {s.title === "set.sec.payroll" && (
            <div className="border-t border-border p-5">
              <div className="mb-3 flex items-center gap-3 text-[13.5px] font-medium"><span className="flex-1">{t("set.r.certificatePct")}</span>{onSwitch("certificate")}</div>
              <div className={cn("grid gap-3 sm:grid-cols-4", !on("certificate") && "pointer-events-none opacity-40")}>
                {Object.keys(data.payroll.certificatePct).map((d) => (
                  <Field key={d} label={to(d)}>{num(["payroll", "certificatePct", d])}</Field>
                ))}
              </div>
            </div>
          )}
          {s.title === "set.sec.career" && (
            <div className="border-t border-border p-5">
              <div className="mb-3 text-[13.5px] font-medium">{t("set.r.promotionYears")}</div>
              <div className="grid grid-cols-5 gap-3">
                {Object.keys(data.career.promotionYears).sort((a, b) => Number(b) - Number(a)).map((g) => (
                  <Field key={g} label={t("set.grade", { n: g })}>{num(["career", "promotionYears", g])}</Field>
                ))}
              </div>
            </div>
          )}
        </Card>
      ))}
      <CustomRules rules={data.payroll.customRules ?? []} onChange={(v) => put(["payroll", "customRules"], v)} />
      <Card>
        <CardHeader title={t("set.scale")} description={t("set.scaleHint")}
          actions={<>{onSwitch("salaryScale")}<Button size="sm" variant="ghost" onClick={() => void resetSec("salaryScale")}><RotateCcw />{t("set.resetSection")}</Button></>} />
        <div className={cn("overflow-x-auto p-4", !on("salaryScale") && "pointer-events-none opacity-40")}>
          <table className="text-[12.5px]">
            <thead><tr><th />{Array.from({ length: 11 }, (_, i) => <th key={i} className="px-1 pb-2 text-center font-semibold text-muted">{i + 1}</th>)}</tr></thead>
            <tbody>
              {Object.keys(data.salaryScale).sort((a, b) => Number(a) - Number(b)).map((g) => (
                <tr key={g}>
                  <td className="whitespace-nowrap pe-3 font-medium">{t("set.grade", { n: g })}</td>
                  {data.salaryScale[g].map((v: number, i: number) => (
                    <td key={i} className="p-0.5">
                      <input type="number" dir="ltr" value={v} onChange={(e) => put(["salaryScale", g, String(i)], Number(e.target.value))}
                        className="h-8 w-[88px] rounded border border-border bg-surface px-1.5 text-end tabular focus:border-accent focus:outline-none" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

const LIST_SECTIONS: { key: string; label: Key }[] = [
  { key: "job_title", label: "list.job_title" }, { key: "specialization", label: "list.specialization" }, { key: "university", label: "list.university" },
  { key: "department", label: "list.department" }, { key: "division", label: "list.division" }, { key: "unit", label: "list.unit" },
  { key: "paper_type", label: "list.paper_type" },
];

/** Saved choices offered in the forms; typed once, picked afterwards. */
function Lists() {
  const { t } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, setData, loading } = useAsync<Record<string, string[]>>(() => call("lists.get"), []);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ key: string; old: string; v: string } | null>(null);
  const run = async (method: string, params: Record<string, unknown>) => {
    try { setData(await call(method, params)); resetSuggestions(); } catch (e) { toast.error(errorText(t, e)); }
  };
  if (loading && !data) return <SkeletonRows />;
  return (
    <>
      <p className="text-[13px] text-muted">{t("list.hint")}</p>
      {LIST_SECTIONS.map((sec) => (
        <Card key={sec.key}>
          <CardHeader title={t(sec.label)} description={t("list.count", { n: data?.[sec.key]?.length ?? 0 })} />
          <div className="flex flex-wrap gap-1.5 p-4">
            {(data?.[sec.key] ?? []).map((v) => editing?.key === sec.key && editing.old === v ? (
              <form key={v} className="flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); const n = editing.v.trim(); setEditing(null);
                if (n && n !== v) await run("lists.rename", { key: sec.key, old: v, new: n }); }}>
                <Input autoFocus value={editing.v} onChange={(e) => setEditing({ ...editing, v: e.target.value })} className="h-8 w-56" onBlur={() => setEditing(null)} />
              </form>
            ) : (
              <span key={v} className="group inline-flex h-8 items-center gap-1 rounded-full border border-border bg-surface-2/60 ps-3 pe-1 text-[12.5px]">
                <button className="max-w-[260px] truncate hover:text-accent" title={t("a.rename")} onClick={() => setEditing({ key: sec.key, old: v, v })}>{v}</button>
                <button aria-label={t("a.remove")} title={t("a.remove")} className="grid size-6 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                  onClick={async () => { if (await confirm({ title: t("a.remove"), text: t("list.removeText", { v }), confirm: t("a.remove"), danger: true })) await run("lists.remove", { key: sec.key, value: v }); }}>
                  <Trash className="size-3.5" />
                </button>
              </span>
            ))}
            <form className="flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); const v = (draft[sec.key] ?? "").trim(); if (!v) return;
              await run("lists.add", { key: sec.key, value: v }); setDraft((d) => ({ ...d, [sec.key]: "" })); }}>
              <Input value={draft[sec.key] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [sec.key]: e.target.value }))} placeholder={t("list.addPh")} className="h-8 w-48" />
              <Button size="sm" variant="ghost" type="submit" aria-label={t("a.add")}><Plus /></Button>
            </form>
          </div>
        </Card>
      ))}
    </>
  );
}

function Weekend({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const { lang } = useI18n();
  // Python weekday numbers (0 = Monday); shown Saturday first
  const order = [5, 6, 0, 1, 2, 3, 4];
  const name = (d: number) => new Date(2024, 0, 1 + d).toLocaleDateString(lang === "ar" ? "ar-IQ" : "en-GB", { weekday: lang === "ar" ? "long" : "short" });
  return (
    <div className="flex flex-wrap gap-1">
      {order.map((d) => {
        const on = value.includes(d);
        return (
          <button key={d} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort())}
            className={cn("u-press h-8 rounded-md border px-2.5 text-[12.5px]", on ? "border-primary bg-primary text-primary-fg" : "border-border text-muted hover:bg-surface-2")}>{name(d)}</button>
        );
      })}
    </div>
  );
}

type CustomRule = { id: string; name: string; type: "allowance" | "deduction"; mode: "fixed" | "pct"; value: number; degrees: string[]; shift: string; enabled: boolean };
const DEGREES = ["primary", "intermediate", "secondary", "diploma", "bachelor", "higher_diploma", "master", "phd"];

function CustomRules({ rules, onChange }: { rules: CustomRule[]; onChange: (v: CustomRule[]) => void }) {
  const { t, to } = useI18n();
  const upd = (i: number, patch: Partial<CustomRule>) => onChange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => onChange([...rules, { id: Math.random().toString(36).slice(2, 10), name: "", type: "allowance", mode: "fixed", value: 0, degrees: [], shift: "both", enabled: true }]);
  return (
    <Card>
      <CardHeader title={t("set.customRules")} description={t("set.customRulesHint")} actions={<Button size="sm" onClick={add}><Plus />{t("set.addRule")}</Button>} />
      {!rules.length ? <div className="px-5 py-6 text-center text-[13px] text-muted">{t("set.noCustomRules")}</div> : (
        <ul className="divide-y divide-border">
          {rules.map((r, i) => (
            <li key={r.id} className={cn("grid items-end gap-3 px-5 py-3.5 sm:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_auto]", !r.enabled && "opacity-60")}>
              <Field label={t("set.ruleName")}><Input value={r.name} onChange={(e) => upd(i, { name: e.target.value })} /></Field>
              <Field label={t("set.ruleType")}>
                <Select value={r.type} onChange={(v) => upd(i, { type: (v ?? "allowance") as CustomRule["type"] })} options={[{ value: "allowance", label: to("allowance") }, { value: "deduction", label: to("deduction") }]} />
              </Field>
              <Field label={t("set.ruleValue")}>
                <div className="flex gap-1.5">
                  <Input type="number" step="any" min={0} dir="ltr" className="min-w-0 flex-1" value={r.value} onChange={(e) => upd(i, { value: Number(e.target.value) || 0 })} />
                  <Segmented size="sm" value={r.mode} onChange={(v) => upd(i, { mode: v as CustomRule["mode"] })} options={[{ value: "fixed", label: "IQD" }, { value: "pct", label: "%" }]} />
                </div>
              </Field>
              <Field label={t("set.ruleDegrees")}>
                <Select value={r.degrees[0] ?? ""} onChange={(v) => upd(i, { degrees: v ? [v] : [] })}
                  options={[{ value: "", label: t("set.allDegrees") }, ...DEGREES.map((d) => ({ value: d, label: to(d) }))]} />
              </Field>
              <Field label={t("set.ruleShift")}>
                <Select value={r.shift} onChange={(v) => upd(i, { shift: v ?? "both" })} options={["both", "morning", "evening"].map((v) => ({ value: v, label: to(v) }))} />
              </Field>
              <div className="flex h-9 items-center gap-2">
                <Switch checked={r.enabled} onChange={(v) => upd(i, { enabled: v })} />
                <Button size="icon" variant="ghost" aria-label={t("a.delete")} onClick={() => onChange(rules.filter((_, j) => j !== i))}><Trash /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Templates() {
  const { t, tf, to } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { schema } = useSession();
  const { data, loading, reload } = useAsync<any>(() => call("templates.list"), []);
  const [cur, setCur] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const list: any[] = data?.templates ?? [];
  useEffect(() => { if (!cur && list.length) setCur(list[0]); }, [list.length]); // eslint-disable-line
  const docTypes = useMemo(() => schema.documents?.fields.find((f) => f.key === "doc_type")?.options ?? [], [schema]);
  const save = async () => {
    setBusy(true);
    try { const r = await call("templates.save", { template: cur }); setCur(r); void reload(); toast.success(t("c.saved")); } catch (e) { toast.error(errorText(t, e)); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!cur?.id || !(await confirm({ title: t("a.delete"), text: cur.name, danger: true, confirm: t("a.delete") }))) return;
    try { await call("templates.delete", { id: cur.id }); setCur(null); void reload(); } catch (e) { toast.error(errorText(t, e)); }
  };
  const insert = (ph: string) => {
    const el = document.getElementById("tpl-body") as HTMLTextAreaElement | null;
    const tok = `{{${ph}}}`;
    const body: string = cur?.body ?? "";
    const at = el ? el.selectionStart : body.length;
    setCur({ ...cur, body: body.slice(0, at) + tok + body.slice(el ? el.selectionEnd : at) });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + tok.length, at + tok.length); });
  };
  if (loading && !data) return <SkeletonRows />;
  return (
    <Card>
      <CardHeader title={t("set.templates")} description={t("set.templatesHint")} actions={<Button size="sm" onClick={() => setCur({ name: "", body: "" })}><Plus />{t("set.newTemplate")}</Button>} />
      <div className="grid md:grid-cols-[220px_1fr]">
        <ul className="border-b border-border p-2 md:border-b-0 md:border-e">
          {list.map((x) => (
            <li key={x.id}><button onClick={() => setCur(x)} className={cn("w-full rounded-md px-3 py-2 text-start text-[13px]", cur?.id === x.id ? "bg-accent-soft font-semibold text-accent-strong" : "hover:bg-surface-2")}>{x.name}</button></li>
          ))}
        </ul>
        {cur ? (
          <div className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("usr.fullName")}><Input value={cur.name ?? ""} onChange={(e) => setCur({ ...cur, name: e.target.value })} /></Field>
              <Field label={tf("doc_type")}><Select value={cur.doc_type} onChange={(v) => setCur({ ...cur, doc_type: v })} clearable options={docTypes.map((o) => ({ value: o, label: to(o) }))} /></Field>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(data.placeholders as string[]).map((p) => (
                <button key={p} onClick={() => insert(p)} className="rounded-full border border-border px-2.5 py-0.5 text-[11.5px] text-muted hover:border-accent hover:text-accent">{p === "today" ? t("c.today") : p === "org" ? t("set.org") : tf(p)}</button>
              ))}
            </div>
            <Textarea id="tpl-body" rows={14} value={cur.body ?? ""} onChange={(e) => setCur({ ...cur, body: e.target.value })} className="leading-loose" />
            <div className="flex gap-2">
              <Button variant="primary" loading={busy} onClick={save}><Save />{t("a.save")}</Button>
              {cur.id && <Button variant="danger" onClick={del}><Trash />{t("a.delete")}</Button>}
            </div>
          </div>
        ) : <EmptyState small title={t("c.nothing")} />}
      </div>
    </Card>
  );
}

function About() {
  const { t } = useI18n();
  const { data: info } = useAsync<any>(() => api.info(), []);
  return (
    <Card className="p-8">
      <div className="font-kufi text-[28px] font-bold text-accent-strong">UniStaff</div>
      <div className="mb-1 text-[13px] text-muted">Department Administration System · <span dir="ltr">v{info?.version ?? ""}</span></div>
      <p className="mt-4 max-w-2xl text-[13.5px] leading-relaxed">{t("set.aboutText")}</p>
      <p className="mt-3 text-[12.5px] text-muted">{t("set.licences")}</p>
      {info && <p className="mt-6 text-[11.5px] text-muted" dir="ltr">Engine: Python {info.python} · {info.platform}</p>}
    </Card>
  );
}
