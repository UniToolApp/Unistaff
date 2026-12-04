import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { Card, CardHeader, Stat } from "../components/ui/card";
import { Bars, Columns } from "../components/ui/charts";
import { Segmented } from "../components/ui/controls";
import { SkeletonRows } from "../components/ui/misc";
import { call } from "../lib/engine";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { fmtMonth, fmtNum } from "../lib/utils";

const S1 = "var(--series-1)", S2 = "var(--series-2)";

/** Year at a glance: payroll, leave, attendance, recognition and the shape of the staff. */
export function Analytics() {
  const { t, to, lang } = useI18n();
  const { can } = useSession();
  const y = new Date().getFullYear();
  const [year, setYear] = useState(String(y));
  const { data: a, loading } = useAsync<any>(() => call("reports.analytics", { year: Number(year) }), [year]);
  if (loading && !a) return <SkeletonRows rows={6} />;
  if (!a) return null;
  const mlab = a.months.map((m: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { month: "short" }).format(new Date(m + "-01T00:00:00")));
  const tip = (i: number) => fmtMonth(a.months[i], lang);
  const sum = (rows: any[] | undefined, k: string) => (rows ?? []).reduce((s, r) => s + Number(r[k] || 0), 0);
  const payTotal = sum(a.payroll, "morning") + sum(a.payroll, "evening");
  const payMonths = (a.payroll ?? []).filter((r: any) => r.has).length;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <CalendarDays className="size-4 text-muted" />
        <Segmented value={year} onChange={setYear} options={[y - 2, y - 1, y].map((n) => ({ value: String(n), label: String(n) }))} />
      </div>
      <div className="u-stagger grid grid-cols-2 gap-3 xl:grid-cols-4">
        {a.payroll && <Stat compact label={t("an.payTotal")} value={fmtNum(payTotal)} hint={t("an.payMonths", { n: payMonths })} />}
        {a.leaves && <Stat compact label={t("an.leaveDays")} value={fmtNum(sum(a.leaves, "days"))} hint={t("an.requests", { n: sum(a.leaves, "requests") })} />}
        {a.attendance && <Stat compact label={t("an.absenceDays")} value={fmtNum(sum(a.attendance, "absence"))} hint={t("an.lateTimes", { n: sum(a.attendance, "late") })} />}
        {a.recognition && <Stat compact label={t("an.thanks")} value={fmtNum(sum(a.recognition, "thanks"))} hint={t("an.penalties", { n: sum(a.recognition, "penalties") })} />}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {can("finance") && a.payroll && (
          <Card className="xl:col-span-2"><CardHeader title={t("an.payroll")} description={t("an.payrollSub")} />
            <div className="p-5"><Columns data={a.payroll} labels={mlab} tipTitle={tip} stacked height={240}
              series={[{ key: "morning", label: t("pay.morning"), color: S1 }, { key: "evening", label: t("pay.evening"), color: S2 }]} /></div>
          </Card>
        )}
        {a.leaves && (
          <Card><CardHeader title={t("an.leaves")} />
            <div className="p-5"><Columns data={a.leaves} labels={mlab} tipTitle={tip} series={[{ key: "days", label: t("an.leaveDays"), color: S1 }]} /></div>
          </Card>
        )}
        {a.attendance && (
          <Card><CardHeader title={t("an.attendance")} />
            <div className="p-5"><Columns data={a.attendance} labels={mlab} tipTitle={tip}
              series={[{ key: "absence", label: t("an.absenceDays"), color: S1 }, { key: "late", label: t("an.lateLabel"), color: S2 }]} /></div>
          </Card>
        )}
        {a.recognition && (
          <Card><CardHeader title={t("an.recognition")} />
            <div className="p-5"><Columns data={a.recognition} labels={mlab} tipTitle={tip}
              series={[{ key: "thanks", label: t("an.thanks"), color: S1 }, { key: "penalties", label: t("an.penaltiesLabel"), color: S2 }]} /></div>
          </Card>
        )}
        {a.hires && (
          <Card><CardHeader title={t("an.hires")} />
            <div className="p-5"><Columns data={a.hires} labels={a.hires.map((h: any) => h.year)} series={[{ key: "n", label: t("an.hired"), color: S1 }]} height={180} /></div>
          </Card>
        )}
        {a.age && (
          <Card><CardHeader title={t("an.age")} /><div className="p-5"><Bars rows={a.age.map((r: any) => ({ label: r.k, n: r.n }))} /></div></Card>
        )}
        {a.service && (
          <Card><CardHeader title={t("an.service")} /><div className="p-5"><Bars rows={a.service.map((r: any) => ({ label: t("an.years", { r: r.k }), n: r.n }))} /></div></Card>
        )}
        {a.degree && (
          <Card><CardHeader title={t("an.degree")} /><div className="p-5"><Bars rows={a.degree.map((r: any) => ({ label: to(r.k), n: r.n }))} /></div></Card>
        )}
        {a.gender?.length > 0 && (
          <Card><CardHeader title={t("an.gender")} /><div className="p-5"><Bars rows={a.gender.map((r: any) => ({ label: to(r.k), n: r.n }))} /></div></Card>
        )}
      </div>
    </div>
  );
}
