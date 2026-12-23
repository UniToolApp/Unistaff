import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, onAuthLost } from "./engine";

export interface User { id: number; username: string; full_name: string; role: "admin" | "hr" | "accounts" | "viewer" }
export interface FieldDef { key: string; type: string; required?: boolean; options?: string[]; default?: any;
  showIf?: { field: string; values: string[] }; wide?: boolean }
export interface KindDef { name: string; group: "hr" | "finance"; title: string; date: string | null; employee: boolean; columns: string[];
  filters: string[]; fields: FieldDef[] }

interface Session {
  ready: boolean;
  locked: boolean;
  pin: boolean;
  idleMinutes: number;
  /** why the first contact with the engine failed */ failed: string | null;
  needsSetup: boolean;
  user: User | null;
  perms: Record<string, "read" | "write" | undefined>;
  schema: Record<string, KindDef>;
  can: (group: string | null, level?: "read" | "write") => boolean;
  refresh: () => Promise<void>;
  setStatus: (s: any) => void;
  signOut: () => Promise<void>;
}
const Ctx = createContext<Session>(null!);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<{ ready: boolean; needsSetup: boolean; user: User | null; perms: any; locked: boolean; pin: boolean; idleMinutes: number; failed: string | null }>(
    { ready: false, needsSetup: false, user: null, perms: {}, locked: false, pin: false, idleMinutes: 0, failed: null });
  const [schema, setSchema] = useState<Record<string, KindDef>>({});
  const setStatus = useCallback((s: any) => setSt({ ready: true, needsSetup: s.needsSetup, user: s.user, perms: s.permissions || {}, locked: !!s.locked, pin: !!s.pin, idleMinutes: s.idleMinutes ?? 0, failed: null }), []);
  const refresh = useCallback(async () => {
    const s = await api.authStatus();
    if (!s.locked) setSchema(await api.schema());
    setStatus(s);
  }, [setStatus]);
  useEffect(() => { refresh().catch((e) => setSt((x) => ({ ...x, ready: true, failed: e?.message || String(e) }))); }, [refresh]);
  useEffect(() => onAuthLost(() => { refresh().catch(() => undefined); }), [refresh]);
  const can = useCallback((group: string | null, level: "read" | "write" = "read") => {
    if (!st.user) return false;
    if (!group) return true;
    const p = st.perms[group];
    return p === "write" || (p === "read" && level === "read");
  }, [st]);
  const signOut = useCallback(async () => { setStatus(await api.logout()); }, [setStatus]);
  return <Ctx.Provider value={{ ...st, schema, can, refresh, setStatus, signOut }}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
