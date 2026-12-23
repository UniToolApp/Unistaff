/** Bridge to the Python engine: Tauri `invoke` in the desktop app, POST /rpc in the browser. */
export class EngineError extends Error {
  constructor(public code: string, message: string, public data?: any) {
    super(message);
  }
}

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
let seq = 0;
type Listener = (down: boolean, detail?: string) => void;
const listeners = new Set<Listener>();
export const onEngineState = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
const authListeners = new Set<() => void>();
export const onAuthLost = (l: () => void) => { authListeners.add(l); return () => { authListeners.delete(l); }; };

export async function call<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  let reply: any;
  try {
    if (isTauri) {
      const { invoke } = await import("@tauri-apps/api/core");
      reply = await invoke("engine_call", { method, params });
    } else {
      const r = await fetch("/rpc", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ++seq, method, params }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      reply = await r.json();
    }
  } catch (e: any) {
    const msg = typeof e === "string" ? e : e?.message ?? String(e);
    listeners.forEach((l) => l(true, msg));
    throw new EngineError("engine_down", msg);
  }
  if (reply && reply.error) {
    const err = reply.error;
    if (err.code === "auth_required" || err.code === "locked") authListeners.forEach((l) => l());
    throw new EngineError(err.code, err.message, err.data);
  }
  return (reply && typeof reply === "object" && "result" in reply ? reply.result : reply) as T;
}

export interface Job { id: string; kind: string; total: number; done: number; status: "running" | "done" | "error" | "cancelled";
  result: any; error: { code: string; message: string; data?: any } | null; message: string; started: number }

export const api = {
  info: () => call("app.info"),
  schema: () => call("meta.schema"),
  authStatus: () => call("auth.status"),
  login: (username: string, password: string) => call("auth.login", { username, password }),
  setup: (username: string, password: string, full_name: string) => call("auth.setup", { username, password, full_name }),
  logout: () => call("auth.logout"),
  dashboard: () => call("app.dashboard"),
  navBadges: () => call<Record<string, number>>("app.navBadges"),
  search: (q: string) => call<any[]>("app.search", { q }),
  list: (kind: string, p: Record<string, unknown> = {}) => call<{ total: number; rows: any[] }>("records.list", { kind, ...p }),
  get: (kind: string, id: number) => call("records.get", { kind, id }),
  save: (kind: string, record: any, force = false, apply = true) => call("records.save", { kind, record, force, apply }),
  del: (kind: string, ids: number[]) => call<{ ids: number[] }>("records.delete", { kind, ids }),
  restore: (kind: string, ids: number[]) => call("records.restore", { kind, ids }),
  purge: (kind: string, ids: number[]) => call("records.purge", { kind, ids }),
  duplicate: (kind: string, id: number) => call("records.duplicate", { kind, id }),
  lookup: (kind: string, q = "", ids?: number[]) => call<any[]>("records.lookup", { kind, q, ids }),
  profile: (id: number) => call("employees.profile", { id }),
  job: (id: string) => call<Job>("job.status", { id }),
  cancelJob: (id: string) => call("job.cancel", { id }),
};
