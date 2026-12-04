import { KeyRound, Languages, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Field } from "../components/ui/controls";
import { Input } from "../components/ui/input";
import { api } from "../lib/engine";
import { errorText, useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";

export default function Login() {
  const { t, lang, setLang } = useI18n();
  const s = useSession();
  const setup = s.needsSetup;
  const [u, setU] = useState("");
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (setup && pw !== pw2) { setErr({ field: "pw2", text: t("auth.mismatch") }); return; }
    setBusy(true);
    try {
      const st = setup ? await api.setup(u, pw, name) : await api.login(u, pw);
      s.setStatus(st);
    } catch (e: any) {
      setErr({ field: e?.data?.field === "username" ? "u" : "pw", text: errorText(t, e) });
    } finally { setBusy(false); }
  };
  return (
    <div className="relative grid h-[calc(100%-32px)] place-items-center overflow-auto bg-bg p-6">
      <div className="pointer-events-none absolute inset-0 [background:radial-gradient(900px_420px_at_50%_0%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_70%)]" />
      <form onSubmit={submit} className="u-dialog relative w-[min(92vw,400px)] rounded-xl border border-border bg-surface p-7 shadow-xl">
        <div className="mb-6 text-center">
          <div className="font-kufi text-[26px] font-bold" dir="ltr">UniStaff</div>
          <div className="text-[12.5px] text-muted">{t("app.tagline")}</div>
        </div>
        <h1 className="flex items-center gap-2 text-[15px] font-semibold">{setup ? <KeyRound className="size-4 text-accent" /> : <LockKeyhole className="size-4 text-accent" />}{t(setup ? "auth.setupTitle" : "auth.title")}</h1>
        <p className="mb-5 mt-1 text-[12.5px] text-muted">{t(setup ? "auth.setupSub" : "auth.sub")}</p>
        <div className="space-y-4">
          {setup && <Field label={t("usr.fullName")}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>}
          <Field label={t("usr.username")} error={err?.field === "u" ? err.text : undefined}>
            <Input autoFocus dir="ltr" value={u} invalid={err?.field === "u"} onChange={(e) => setU(e.target.value)} autoComplete="username" />
          </Field>
          <Field label={t("usr.password")} error={err?.field === "pw" ? err.text : undefined}>
            <Input type="password" dir="ltr" value={pw} invalid={err?.field === "pw"} onChange={(e) => setPw(e.target.value)} autoComplete={setup ? "new-password" : "current-password"} />
          </Field>
          {setup && (
            <Field label={t("auth.confirm")} error={err?.field === "pw2" ? err.text : undefined}>
              <Input type="password" dir="ltr" value={pw2} invalid={err?.field === "pw2"} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
            </Field>
          )}
        </div>
        <Button type="submit" variant="primary" size="lg" className="mt-6 w-full" loading={busy}>{t(setup ? "auth.create" : "auth.signIn")}</Button>
        <div className="mt-5 flex items-center justify-between text-[12px] text-muted">
          <span>{t("auth.offline")}</span>
          <button type="button" className="inline-flex items-center gap-1 hover:text-fg" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            <Languages className="size-3.5" />{lang === "ar" ? "English" : "العربية"}
          </button>
        </div>
      </form>
    </div>
  );
}
