import { Paperclip, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { RefPicker } from "../components/records/fields";
import { Badge, toneOf } from "../components/ui/badge";
import { Card, PageHeader } from "../components/ui/card";
import { DatePicker } from "../components/ui/datepicker";
import { Input } from "../components/ui/input";
import { EmptyState, SkeletonRows, Tabs } from "../components/ui/misc";
import { Select } from "../components/ui/select";
import { call } from "../lib/engine";
import { openAttachment } from "../lib/files";
import { useI18n } from "../lib/i18n";
import { recordHref } from "../lib/pages";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { debounce, fmtBytes, fmtDate } from "../lib/utils";

export default function Archive({ route }: { route: string[] }) {
  const { t } = useI18n();
  const tab = route[1] === "files" ? "files" : "search";
  return (
    <>
      <PageHeader title={t("arc.title")} subtitle={t("arc.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("archive", v === "files" ? "files" : "")} className="mb-5"
        tabs={[{ value: "search", label: t("a.search") }, { value: "files", label: t("arc.files") }]} />
      {tab === "search" ? <SearchAll /> : <Files />}
    </>
  );
}

function SearchAll() {
  const { t, tk, to, lang } = useI18n();
  const { schema } = useSession();
  const [qLive, setQLive] = useState("");
  const [q, setQ] = useState("");
  const setQd = useMemo(() => debounce(setQ, 250), []);
  const [kind, setKind] = useState<string | null>(null);
  const [emp, setEmp] = useState<number | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to_, setTo] = useState<string | null>(null);
  const active = !!(q || emp || from || to_ || kind);
  const { data, loading } = useAsync<any[]>(() => active ? call("archive.search", { q, kind: kind ?? "", employee_id: emp, date_from: from ?? "", date_to: to_ ?? "" }) : Promise.resolve([]), [q, kind, emp, from, to_]);
  const kinds = Object.keys(schema).filter((k) => k !== "advance_payments");
  const groups = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const r of data ?? []) { const l = m.get(r.kind) ?? []; l.push(r); m.set(r.kind, l); }
    return [...m.entries()];
  }, [data]);
  return (
    <>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <Input autoFocus value={qLive} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }} placeholder={t("arc.placeholder")} className="h-12 ps-12 text-[15px]" />
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="w-64"><RefPicker kind="employees" value={emp} onChange={setEmp} placeholder={t("c.employee")} /></div>
        <Select value={kind} onChange={setKind} clearable placeholder={t("arc.kind")} options={kinds.map((k) => ({ value: k, label: tk(k) }))} className="w-52" />
        <DatePicker value={from} onChange={setFrom} placeholder={t("c.from")} className="w-40" />
        <DatePicker value={to_} onChange={setTo} placeholder={t("c.to")} className="w-40" />
        {data && active && <span className="ms-auto text-[12.5px] text-muted">{t("c.records", { n: data.length })}</span>}
      </div>
      {!active ? <EmptyState title={t("arc.hint")} /> : loading && !data ? <SkeletonRows /> : !data?.length ? <EmptyState title={t("c.noResults")} /> : (
        <div className="u-stagger space-y-5">
          {groups.map(([k, rows]) => (
            <Card key={k} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-border bg-surface-2/50 px-5 py-2.5 text-[13px] font-semibold">{tk(k)}<Badge>{rows.length}</Badge></div>
              <ul className="divide-y divide-border">
                {rows.map((r) => (
                  <li key={r.id}>
                    <a href={recordHref(k, r.id, r.employee_id)} className="flex items-center gap-4 px-5 py-2.5 text-[13px] transition-colors hover:bg-surface-2/60">
                      <span className="w-28 shrink-0 text-[12px] tabular text-muted">{r.date ? fmtDate(r.date, lang) : "—"}</span>
                      <span className="min-w-0 flex-1 truncate">{to(r.title) || r.title}</span>
                      {r.doc_no && <span className="text-[12px] text-muted" dir="ltr">#{r.doc_no}</span>}
                      {r.employee_name && k !== "employees" && <span className="text-[12.5px] text-muted">{r.employee_name}</span>}
                      {r.type && <Badge tone={toneOf(r.type)}>{to(r.type)}</Badge>}
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function Files() {
  const { t, tk, lang } = useI18n();
  const [qLive, setQLive] = useState("");
  const [q, setQ] = useState("");
  const setQd = useMemo(() => debounce(setQ, 250), []);
  const { data, loading } = useAsync<any[]>(() => call("files.search", { q }), [q]);
  return (
    <>
      <Input value={qLive} onChange={(e) => { setQLive(e.target.value); setQd(e.target.value); }} placeholder={t("a.search")} className="mb-4 w-72" />
      {loading && !data ? <SkeletonRows /> : !data?.length ? <EmptyState title={t("c.noFiles")} /> : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border">
            {data.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-5 py-2.5 text-[13px]">
                <Paperclip className="size-4 shrink-0 text-muted" />
                <button className="min-w-0 flex-1 truncate text-start hover:text-accent" dir="auto" onClick={() => void openAttachment(f.id)}>{f.file_name}</button>
                <a href={recordHref(f.entity, f.entity_id, f.owner_employee)} className="text-[12.5px] text-muted hover:text-accent">{tk(f.entity)}</a>
                <span className="w-20 text-end text-[12px] text-muted" dir="ltr">{fmtBytes(f.size)}</span>
                <span className="w-28 text-end text-[12px] text-muted">{fmtDate(f.added_at, lang)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
