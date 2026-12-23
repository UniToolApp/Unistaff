import { Activity, AlarmClock, Award, Briefcase, CalendarClock, CalendarDays, CircleCheck, CircleX, FileWarning, FileText, GraduationCap, Hourglass, ListTodo, Moon, Plus, Sparkles, Users, Wallet } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, toneOf } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, PageHeader, Stat } from "../components/ui/card";
import { Bars, Celebrate, EmptyState, Skeleton } from "../components/ui/misc";
import { useToast } from "../components/ui/toast";
import { useFlip, useLongPress, useSortable } from "../lib/arrange";
import { api, call } from "../lib/engine";
import { errorText, logSummary, useI18n, type Key } from "../lib/i18n";
import { useJob } from "../lib/job";
import { useNav } from "../lib/navprefs";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { cn, daysBetween, fmtDate, fmtDateTime, fmtMonth, fmtNum, today } from "../lib/utils";

const ORDER_KEY = "unistaff.dashOrder";
const ALL_CARDS = ["upcoming", "pendingLeaves", "incomplete", "endingAssign", "endingContracts", "overdueTasks", "retiring", "finance", "byDegree", "byDepartment", "recent"];

export default function Dashboard(_: { route: string[] }) {
  const i18n = useI18n();
  const { t, lang, to } = i18n;
  const { user, can } = useSession();
  const toast = useToast();
  const job = useJob();
  const nav = useNav();
  const { data: d, loading, error, reload } = useAsync<any>(() => api.dashboard(), []);
  const [celebrate, setCelebrate] = useState<any>(null);
  const [order, setOrder] = useState<string[]>(() => {
    try { const s = JSON.parse(localStorage.getItem(ORDER_KEY) || "null"); if (Array.isArray(s)) return [...s.filter((x) => ALL_CARDS.includes(x)), ...ALL_CARDS.filter((x) => !s.includes(x))]; } catch { /* ignore */ }
    return ALL_CARDS;
  });
  const grid = useRef<HTMLDivElement>(null);
  const sort = useSortable(
    (from, to) => setOrder((o) => { const l = [...o]; l.splice(l.indexOf(from), 1); l.splice(l.indexOf(to), 0, from); return l; }),
    () => setOrder((o) => { localStorage.setItem(ORDER_KEY, JSON.stringify(o)); return o; }));
  useFlip(grid, null, order.join(","));
  const lp = useLongPress(() => nav.setArranging(true));

  const tryExample = async () => {
    try {
      const r = await job.run(call("demo.create", {}));
      setCelebrate(r);
      reload();
    } catch (e) { toast.error(errorText(t, e)); }
  };
  const decide = async (id: number, status: string) => {
    try { await call("leave.decide", { id, status }); toast.success(t("c.saved")); reload(); } catch (e) { toast.error(errorText(t, e)); }
  };

  const cards = useMemo((): Record<string, { show: boolean; el: ReactNode }> => {
    if (!d) return {};
    const empty = <div className="py-6 text-center text-[12.5px] text-muted">{t("dash.allClear")}</div>;
    const list = (rows: any[] | undefined, render: (r: any) => ReactNode) => !rows?.length ? empty : <ul className="u-stagger divide-y divide-border">{rows.map(render)}</ul>;
    const when = (date: string) => {
      const n = daysBetween(today(), date);
      return <Badge tone={n < 0 ? "danger" : n <= 7 ? "warning" : "neutral"}>{fmtDate(date, lang)}</Badge>;
    };
    const li = "flex items-center gap-3 py-2 text-[13px]";
    const emp = (id: number, name: string) => <a href={`#/employees/${id}`} className="min-w-0 flex-1 truncate font-medium hover:text-accent">{name}</a>;
    return {
      upcoming: { show: !!d.upcoming?.length, el: <DashCard icon={<CalendarClock />} title={t("dash.upcoming")} count={d.upcomingCount} onMore={() => navigate("career")}>
        {list(d.upcoming, (r) => <li key={r.employee_id + r.kind} className={li}>{emp(r.employee_id, r.employee_name)}<Badge tone={r.kind === "bonus" ? "accent" : "success"}>{to(r.kind)}</Badge>{when(r.date)}</li>)}</DashCard> },
      pendingLeaves: { show: !!d.pendingLeaves?.length, el: <DashCard icon={<CalendarDays />} title={t("dash.pendingLeaves")} count={d.pendingLeavesCount} onMore={() => navigate("leaves")}>
        {list(d.pendingLeaves, (r) => <li key={r.id} className={li}>{emp(r.employee_id, r.employee_name)}<span className="text-muted">{to(r.leave_type)} · {t("lv.days", { n: r.days })}</span>
          {can("hr", "write") && <span className="flex gap-1">
            <Button size="icon" variant="ghost" className="size-7 text-success" title={t("a.approve")} aria-label={t("a.approve")} onClick={() => void decide(r.id, "approved")}><CircleCheck /></Button>
            <Button size="icon" variant="ghost" className="size-7 text-danger" title={t("a.reject")} aria-label={t("a.reject")} onClick={() => void decide(r.id, "rejected")}><CircleX /></Button>
          </span>}</li>)}</DashCard> },
      incomplete: { show: !!d.incompleteDocuments?.length, el: <DashCard icon={<FileWarning />} title={t("dash.incomplete")} count={d.incompleteCount} onMore={() => navigate("documents")}>
        {list(d.incompleteDocuments, (r) => <li key={r.id} className={li}><a href={`#/documents/${r.id}`} className="min-w-0 flex-1 truncate hover:text-accent">{r.subject}</a>
          <span className="text-[12px] text-muted" dir="auto">{r.doc_no}</span><span className="text-[12px] text-muted">{fmtDate(r.doc_date, lang)}</span></li>)}</DashCard> },
      endingAssign: { show: !!d.endingAssignments?.length, el: <DashCard icon={<Briefcase />} title={t("dash.endingAssign")} count={d.endingAssignments?.length} onMore={() => navigate("assignments")}>
        {list(d.endingAssignments, (r) => <li key={r.id} className={li}>{emp(r.employee_id, r.employee_name)}<span className="truncate text-muted">{to(r.role)} · {r.unit_name}</span>{when(r.end_date)}</li>)}</DashCard> },
      endingContracts: { show: !!d.endingContracts?.length, el: <DashCard icon={<Hourglass />} title={t("dash.endingContracts")} count={d.endingContracts?.length} onMore={() => navigate("files", "contracts")}>
        {list(d.endingContracts, (r) => <li key={r.employee_id} className={li}>{emp(r.employee_id, r.employee_name)}<span className="text-muted">{to(r.employment_type)}</span>{when(r.end_date)}</li>)}</DashCard> },
      overdueTasks: { show: !!d.overdueTasks?.length, el: <DashCard icon={<ListTodo />} title={t("dash.overdueTasks")} count={d.overdueTasksCount} onMore={() => navigate("tasks")}>
        {list(d.overdueTasks, (r) => <li key={r.id} className={li}><a href={`#/tasks/${r.id}`} className="min-w-0 flex-1 truncate hover:text-accent">{r.title}</a>
          <Badge tone={toneOf(r.priority)}>{to(r.priority)}</Badge>{when(r.due_date)}</li>)}</DashCard> },
      retiring: { show: !!d.retiring?.length, el: <DashCard icon={<GraduationCap />} title={t("dash.retiring")} count={d.retiringCount} onMore={() => navigate("files", "retirements")}>
        {list(d.retiring, (r) => <li key={r.employee_id} className={li}>{emp(r.employee_id, r.employee_name)}{when(r.date)}</li>)}</DashCard> },
      finance: { show: d.payroll !== undefined, el: <DashCard icon={<Wallet />} title={t("dash.finance")} onMore={() => navigate("payroll")}>
        {d.payroll ? (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between"><span className="text-[12.5px] text-muted">{t("dash.lastPayroll")} · {fmtMonth(d.payroll.month, lang)}</span>
              <Badge tone={d.payroll.status === "approved" ? "success" : "warning"}>{t(d.payroll.status === "approved" ? "pay.approved" : "pay.draft")}</Badge></div>
            <div className="tabular text-[28px] font-bold">{fmtNum(d.payroll.totals?.net)} <span className="text-[13px] font-medium text-muted">IQD</span></div>
            <div className="grid grid-cols-2 gap-2 text-[12.5px]">
              {(["morning", "evening"] as const).map((s) => (
                <div key={s} className="rounded-md bg-surface-2 px-3 py-2"><div className="flex items-center gap-1.5 text-muted">{s === "evening" && <Moon className="size-3.5" />}{to(s)}</div>
                  <div className="tabular font-semibold">{fmtNum(d.payroll.totals?.byShift?.[s]?.net ?? 0)}</div></div>
              ))}
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-[12.5px]"><span className="text-muted">{t("dash.advances")}</span><span className="tabular font-semibold" dir="ltr">{fmtNum(d.advancesOutstanding)}</span></div>
          </div>
        ) : <div className="py-6 text-center text-[12.5px] text-muted">{t("pay.noRun")}</div>}
      </DashCard> },
      byDegree: { show: !!d.employees?.byDegree?.length, el: <DashCard icon={<GraduationCap />} title={t("dash.byDegree")}>
        <Bars data={(d.employees?.byDegree ?? []).map((x: any) => ({ label: to(x.k), value: x.n }))} />
        {d.employees?.eveningBachelor > 0 && <div className="mt-4 flex items-center gap-2 rounded-md bg-surface-2 px-3 py-2 text-[12.5px]"><Moon className="size-4 text-accent" />{t("dash.evening")}<span className="ms-auto font-semibold tabular">{d.employees.eveningBachelor}</span></div>}
      </DashCard> },
      byDepartment: { show: !!d.employees?.byDepartment?.length, el: <DashCard icon={<Users />} title={t("dash.byDepartment")}>
        <Bars data={(d.employees?.byDepartment ?? []).map((x: any) => ({ label: x.k, value: x.n }))} /></DashCard> },
      recent: { show: !!d.recent?.length, el: <DashCard icon={<Activity />} title={t("dash.recent")} onMore={() => navigate("users")}>
        {list(d.recent, (r) => <li key={r.id} className={li}><span className="w-32 shrink-0 text-[12px] tabular text-muted">{fmtDateTime(r.ts, lang)}</span>
          <Badge tone={r.action === "delete" ? "danger" : r.action === "create" ? "success" : "neutral"}>{t(`act.${r.action}` as Key)}</Badge>
          <span className="min-w-0 flex-1 truncate"><bdi>{logSummary(i18n, r)}</bdi></span></li>)}</DashCard> },
    };
  }, [d, t, lang, to, can]); // eslint-disable-line

  if (loading && !d) return <><PageHeader title={t("dash.title")} subtitle={t("dash.sub")} /><div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div></>;
  if (!d) return <><PageHeader title={t("dash.title")} subtitle={t("dash.sub")} /><EmptyState title={errorText(t, error)} action={<Button onClick={() => void reload()}>{t("a.retry")}</Button>} /></>;
  const name = user?.full_name || user?.username || "";
  const alerts = ["upcoming", "pendingLeaves", "incomplete", "endingAssign", "endingContracts", "overdueTasks", "retiring"].some((k) => cards[k]?.show);
  return (
    <>
      <PageHeader title={t("dash.welcome", { name })} subtitle={t("dash.sub")}
        actions={<>
          {d.empty && can("admin", "write") && <Button variant="subtle" onClick={tryExample}><Sparkles />{t("dash.try")}</Button>}
          {can("hr", "write") && <Button variant="primary" onClick={() => navigate("employees", "new")}><Plus />{t("dash.addFirst")}</Button>}
        </>} />
      {d.empty && (
        <Card className="mb-6">
          <EmptyState title={t("dash.empty.title")} text={t("dash.empty.text")}
            action={<>
              {can("admin", "write") && <Button variant="subtle" size="lg" onClick={tryExample}><Sparkles />{t("dash.try")}</Button>}
              {can("hr", "write") && <Button size="lg" onClick={() => navigate("employees", "new")}><Plus />{t("dash.addFirst")}</Button>}
            </>} />
        </Card>
      )}
      {d.employees && (
        <div className="u-stagger mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat compact icon={<Users />} tone="accent" label={t("dash.activeEmployees")} value={d.employees.active} onClick={() => navigate("employees")} />
          <Stat compact icon={<FileText />} label={t("dash.newRecords")} value={d.newRecords} onClick={() => navigate("archive")} />
          <Stat compact icon={<FileWarning />} tone={d.incompleteCount ? "warning" : "neutral"} label={t("dash.incomplete")} value={d.incompleteCount} onClick={() => navigate("documents")} />
          <Stat compact icon={<AlarmClock />} tone={d.pendingLeavesCount ? "warning" : "neutral"} label={t("dash.pendingLeaves")} value={d.pendingLeavesCount ?? 0} onClick={() => navigate("leaves")} />
          <Stat compact icon={<CalendarDays />} label={t("dash.onLeave")} value={d.onLeaveToday} onClick={() => navigate("leaves")} />
          <Stat compact icon={<Award />} label={t("dash.activeAssign")} value={d.activeAssignments} onClick={() => navigate("assignments")} />
        </div>
      )}
      {!d.empty && !alerts && <div className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-[13px] text-muted"><CircleCheck className="size-4 text-success" />{t("dash.allClear")}</div>}
      <div ref={grid} className="u-stagger columns-1 gap-4 lg:columns-2 2xl:columns-3" onPointerDown={(e) => { if ((e.target as HTMLElement).closest("[data-card-head]")) lp.handlers.onPointerDown(e); }}
        onPointerMove={lp.handlers.onPointerMove} onPointerUp={lp.handlers.onPointerUp} onPointerLeave={lp.handlers.onPointerLeave}>
        {order.filter((k) => cards[k]?.show).map((k, i) => (
          <div key={k} data-flip={k} data-sort-id={k} data-sort-group={nav.arranging ? "dash" : undefined}
            className={cn("mb-4 break-inside-avoid", nav.arranging && (i % 2 ? "u-jiggle-b" : "u-jiggle"), nav.arranging && "cursor-grab [&_a]:pointer-events-none")}
            onPointerDown={nav.arranging ? sort.start(k, "dash") : undefined}>
            {cards[k].el}
          </div>
        ))}
      </div>
      <Celebrate open={!!celebrate} title={t("dash.tryDone")} onClose={() => setCelebrate(null)}
        items={celebrate ? [{ label: t("nav.employees"), value: celebrate.employees }, { label: t("nav.documents"), value: celebrate.documents }] : []} />
    </>
  );
}

function DashCard({ icon, title, count, onMore, children }: { icon: ReactNode; title: string; count?: number; onMore?: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <Card className="overflow-hidden">
      <div data-card-head><CardHeader className="py-3" icon={icon} title={<span className="flex items-center gap-2">{title}{count ? <span className="rounded-full bg-surface-2 px-1.5 text-[11px] tabular text-muted">{count}</span> : null}</span>}
        actions={onMore && <Button size="sm" variant="ghost" onClick={onMore}>{t("c.showIn")}</Button>} /></div>
      <div className="px-5 py-2.5">{children}</div>
    </Card>
  );
}
