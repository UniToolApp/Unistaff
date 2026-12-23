import { useMemo, useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, PageHeader } from "../components/ui/card";
import { DatePicker } from "../components/ui/datepicker";
import { Dialog } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { EmptyState, SkeletonRows } from "../components/ui/misc";
import { Select } from "../components/ui/select";
import { DataTable, type Col } from "../components/ui/table";
import { call } from "../lib/engine";
import { logSummary, useI18n, type Key } from "../lib/i18n";
import { useAsync } from "../lib/useAsync";
import { debounce, fmtDateTime, fmtNum } from "../lib/utils";

const ACTIONS = ["create", "update", "delete", "restore", "purge", "export", "import", "backup", "generate", "approve", "reopen", "attach", "detach", "reset", "demo", "photo", "photo_remove", "pin_set", "pin_clear"];

export default function Users() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader title={t("usr.audit")} subtitle={t("usr.sub")} />
      <Audit />
    </>
  );
}

function Audit() {
  const i18n = useI18n();
  const { t, tk, tf, to: opt, lang } = i18n;
  const [qLive, setQLive] = useState("");
  const [q, setQ] = useState("");
  const setQd = useMemo(() => debounce(setQ, 250), []);
  const [action, setAction] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [limit, setLimit] = useState(200);
  const [open, setOpen] = useState<any>(null);
  const { data, loading } = useAsync<any>(() => call("audit.list", { q, action: action ?? "", date_from: from ?? "", date_to: to ?? "", limit }), [q, action, from, to, limit]);
  const cols: Col<any>[] = [
    { key: "ts", label: t("usr.when"), render: (r) => <span className="text-muted tabular">{fmtDateTime(r.ts, lang)}</span> },
    { key: "action", label: t("usr.action"), render: (r) => <Badge tone={r.action === "delete" || r.action === "purge" ? "danger" : r.action === "create" ? "success" : "neutral"}>{t(`act.${r.action}` as Key)}</Badge> },
    { key: "entity", label: t("usr.entity"), render: (r) => r.entity ? tk(r.entity) : "" },
    { key: "summary", label: t("usr.summary"), render: (r) => <span className="block max-w-[420px] truncate"><bdi>{logSummary(i18n, r)}</bdi></span> },
    { key: "changes", label: "", sortable: false, render: (r) => r.before || r.after ? <Badge>{t("usr.changes")}</Badge> : null },
  ];
  const diff = (b: any, a: any) => {
    const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(a ?? {})])].filter((k) => !["updated_at", "created_at", "created_by", "deleted_at", "id"].includes(k));
    return keys.filter((k) => JSON.stringify(b?.[k]) !== JSON.stringify(a?.[k]) || !b || !a);
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input value={qLive} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }} placeholder={t("a.search")} className="w-64" />
        <Select value={action} onChange={setAction} clearable placeholder={t("usr.action")} options={ACTIONS.map((a) => ({ value: a, label: t(`act.${a}` as Key) }))} className="w-44" />
        <DatePicker value={from} onChange={setFrom} placeholder={t("c.from")} className="w-40" />
        <DatePicker value={to} onChange={setTo} placeholder={t("c.to")} className="w-40" />
        {data && <span className="ms-auto text-[12.5px] text-muted">{t("c.records", { n: data.total })}</span>}
      </div>
      {loading && !data ? <SkeletonRows /> : !data?.rows.length ? <EmptyState title={t("c.nothing")} /> : (
        <>
          <Card className="overflow-hidden"><DataTable cols={cols} rows={data.rows} onOpen={setOpen} /></Card>
          {data.total > data.rows.length && <div className="mt-4 text-center"><Button onClick={() => setLimit((l) => l + 300)}>{t("a.more")}</Button></div>}
        </>
      )}
      <Dialog open={!!open} onClose={() => setOpen(null)} width={640} title={open ? `${t(`act.${open.action}` as Key)} · ${open.entity ? tk(open.entity) : ""}` : ""}>
        {open && (
          <>
            <div className="mb-4 text-[13px] text-muted">{fmtDateTime(open.ts, lang)}{open.summary ? ` · ${logSummary(i18n, open)}` : ""}</div>
            {open.before || open.after ? (
              <table className="w-full text-[13px]">
                <thead className="text-[12px] text-muted"><tr><th className="py-1.5 text-start font-semibold" /><th className="py-1.5 text-start font-semibold">{t("usr.before")}</th><th className="py-1.5 text-start font-semibold">{t("usr.after")}</th></tr></thead>
                <tbody>{diff(open.before, open.after).map((k) => (
                  <tr key={k} className="border-t border-border align-top">
                    <td className="py-1.5 pe-3 text-muted">{tf(k)}</td>
                    <td className="py-1.5 pe-3 text-danger line-through decoration-danger/40">{fmtVal(k, open.before?.[k], opt)}</td>
                    <td className="py-1.5 text-success">{fmtVal(k, open.after?.[k], opt)}</td>
                  </tr>))}</tbody>
              </table>
            ) : <div className="text-[13px] text-muted">{t("c.nothing")}</div>}
          </>
        )}
      </Dialog>
    </>
  );
}

const fmtVal = (k: string, v: unknown, to: (v: unknown) => string) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? <code dir="ltr" className="block max-h-40 max-w-[260px] overflow-auto whitespace-pre-wrap break-all text-[11px]">{JSON.stringify(v, null, 1)}</code>
  : typeof v === "number" ? (/salary|amount|net|gross|value|installment/.test(k) ? fmtNum(v) : String(v)) : to(v));
