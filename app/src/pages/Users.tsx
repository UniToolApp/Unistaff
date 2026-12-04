import { Pencil, Plus, Trash, UserCheck, UserX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, PageHeader } from "../components/ui/card";
import { Field, Radio, Switch } from "../components/ui/controls";
import { DatePicker } from "../components/ui/datepicker";
import { Dialog, useConfirm } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { useMenu } from "../components/ui/menu";
import { EmptyState, SkeletonRows, Tabs } from "../components/ui/misc";
import { Select } from "../components/ui/select";
import { DataTable, type Col } from "../components/ui/table";
import { useToast } from "../components/ui/toast";
import { call } from "../lib/engine";
import { errorText, useI18n, type Key } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { useAsync } from "../lib/useAsync";
import { cn, debounce, fmtDateTime } from "../lib/utils";

const ROLES = ["admin", "hr", "accounts", "viewer"] as const;
const ACTIONS = ["create", "update", "delete", "restore", "purge", "login", "logout", "password", "export", "import", "backup", "generate", "approve", "reopen", "attach", "detach", "reset", "demo"];

export default function Users({ route }: { route: string[] }) {
  const { t } = useI18n();
  const tab = route[1] === "audit" ? "audit" : "users";
  return (
    <>
      <PageHeader title={t("usr.title")} subtitle={t("usr.sub")} />
      <Tabs value={tab} onChange={(v) => navigate("users", v === "audit" ? "audit" : "")} className="mb-5"
        tabs={[{ value: "users", label: t("usr.users") }, { value: "audit", label: t("usr.audit") }]} />
      {tab === "users" ? <UserList /> : <Audit />}
    </>
  );
}

function UserList() {
  const { t, lang } = useI18n();
  const { user: me, can } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const openMenu = useMenu();
  const { data, loading, reload } = useAsync<any[]>(() => call("users.list"), []);
  const [edit, setEdit] = useState<any>(null);
  const writable = can("admin", "write");
  const del = async (u: any) => {
    if (!(await confirm({ title: t("a.delete"), text: u.full_name, danger: true, confirm: t("a.delete") }))) return;
    try { await call("users.delete", { id: u.id }); void reload(); } catch (e) { toast.error(errorText(t, e)); }
  };
  const toggle = async (u: any) => {
    try { await call("users.save", { user: { ...u, active: !u.active } }); void reload(); } catch (e) { toast.error(errorText(t, e)); }
  };
  const cols: Col<any>[] = [
    { key: "full_name", label: t("usr.fullName"), render: (u) => <span className="font-medium">{u.full_name}{u.id === me?.id && <span className="ms-2 text-[11.5px] text-muted">({t("c.you")})</span>}</span> },
    { key: "username", label: t("usr.username"), render: (u) => <span dir="ltr">{u.username}</span> },
    { key: "role", label: t("usr.role"), render: (u) => <Badge tone={u.role === "admin" ? "accent" : "neutral"}>{t(`usr.role.${u.role}` as Key)}</Badge> },
    { key: "active", label: t("usr.active"), render: (u) => u.active ? <Badge tone="success" dot>{t("c.yes")}</Badge> : <Badge tone="danger" dot>{t("c.no")}</Badge> },
    { key: "last_login", label: t("usr.lastLogin"), render: (u) => <span className="text-muted">{u.last_login ? fmtDateTime(u.last_login, lang) : "—"}</span> },
  ];
  return (
    <>
      {writable && <div className="mb-4 flex justify-end"><Button variant="primary" onClick={() => setEdit({ role: "hr", active: true })}><Plus />{t("usr.new")}</Button></div>}
      {loading && !data ? <SkeletonRows /> : (
        <Card className="overflow-hidden">
          <DataTable cols={cols} rows={data ?? []} onOpen={(u) => writable && setEdit(u)}
            onMenu={(u, e) => writable && openMenu(e, [
              { label: t("a.edit"), icon: Pencil, run: () => setEdit(u) },
              { label: u.active ? t("a.disable") : t("a.enable"), disabled: u.id === me?.id, icon: u.active ? UserX : UserCheck, run: () => void toggle(u) },
              "sep",
              { label: t("a.delete"), icon: Trash, danger: true, disabled: u.id === me?.id, run: () => void del(u) },
            ])} />
        </Card>
      )}
      <UserDialog user={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />
    </>
  );
}

function UserDialog({ user, onClose, onSaved }: { user: any; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [u, setU] = useState<any>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) { setU({ ...user, password: "" }); setErr({}); } }, [user]);
  const save = async () => {
    setBusy(true);
    try { await call("users.save", { user: u }); toast.success(t("c.saved")); onSaved(); }
    catch (e: any) { if (e?.data?.field) setErr({ [e.data.field]: errorText(t, e) }); else if (e?.code === "weak_password") setErr({ password: errorText(t, e) }); else toast.error(errorText(t, e)); }
    finally { setBusy(false); }
  };
  const set = (k: string, v: any) => { setU((x: any) => ({ ...x, [k]: v })); setErr({}); };
  return (
    <Dialog open={!!user} onClose={onClose} title={user?.id ? `${t("a.edit")} · ${user.full_name}` : t("usr.new")} width={560}
      footer={<><Button onClick={onClose}>{t("a.cancel")}</Button><Button variant="primary" loading={busy} onClick={save}>{t("a.save")}</Button></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label={t("usr.fullName")}><Input value={u.full_name ?? ""} onChange={(e) => set("full_name", e.target.value)} autoFocus /></Field>
        <Field label={t("usr.username")} required error={err.username}><Input dir="ltr" value={u.username ?? ""} invalid={!!err.username} onChange={(e) => set("username", e.target.value)} /></Field>
        <Field label={t("usr.password")} required={!user?.id} hint={user?.id ? t("usr.passwordKeep") : undefined} error={err.password} className="sm:col-span-2">
          <Input type="password" dir="ltr" autoComplete="new-password" value={u.password ?? ""} invalid={!!err.password} onChange={(e) => set("password", e.target.value)} />
        </Field>
        <Field label={t("usr.role")} className="sm:col-span-2" error={err.role}>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES.map((r) => (
              <label key={r} className={cn("cursor-pointer rounded-lg border p-3 transition-colors", u.role === r ? "border-accent bg-accent-soft/60" : "border-border hover:bg-surface-2")}>
                <Radio checked={u.role === r} onChange={() => set("role", r)} label={<span className="font-medium">{t(`usr.role.${r}` as Key)}</span>} />
                <div className="ms-7 mt-0.5 text-[12px] text-muted">{t(`usr.role.${r}.d` as Key)}</div>
              </label>
            ))}
          </div>
        </Field>
        {user?.id && <div className="sm:col-span-2"><Switch checked={!!u.active} onChange={(v) => set("active", v)} label={t("usr.active")} /></div>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

function Audit() {
  const { t, tk, tf, lang } = useI18n();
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
    { key: "username", label: t("usr.who"), render: (r) => <span dir="ltr">{r.username ?? "—"}</span> },
    { key: "action", label: t("usr.action"), render: (r) => <Badge tone={r.action === "delete" || r.action === "purge" ? "danger" : r.action === "create" ? "success" : "neutral"}>{t(`act.${r.action}` as Key)}</Badge> },
    { key: "entity", label: t("usr.entity"), render: (r) => r.entity ? tk(r.entity) : "" },
    { key: "summary", label: t("usr.summary"), render: (r) => <span className="block max-w-[420px] truncate">{r.summary}</span> },
    { key: "changes", label: "", sortable: false, render: (r) => r.before || r.after ? <Badge>{t("usr.changes")}</Badge> : null },
  ];
  const diff = (b: any, a: any) => {
    const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(a ?? {})])].filter((k) => !["updated_at", "created_at", "id"].includes(k));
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
            <div className="mb-4 text-[13px] text-muted">{fmtDateTime(open.ts, lang)} · <span dir="ltr">{open.username}</span>{open.summary ? ` · ${open.summary}` : ""}</div>
            {open.before || open.after ? (
              <table className="w-full text-[13px]">
                <thead className="text-[12px] text-muted"><tr><th className="py-1.5 text-start font-semibold" /><th className="py-1.5 text-start font-semibold">{t("usr.before")}</th><th className="py-1.5 text-start font-semibold">{t("usr.after")}</th></tr></thead>
                <tbody>{diff(open.before, open.after).map((k) => (
                  <tr key={k} className="border-t border-border align-top">
                    <td className="py-1.5 pe-3 text-muted">{tf(k)}</td>
                    <td className="py-1.5 pe-3 text-danger line-through decoration-danger/40">{fmtVal(open.before?.[k])}</td>
                    <td className="py-1.5 text-success">{fmtVal(open.after?.[k])}</td>
                  </tr>))}</tbody>
              </table>
            ) : <div className="text-[13px] text-muted">{t("c.nothing")}</div>}
          </>
        )}
      </Dialog>
    </>
  );
}

const fmtVal = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));
