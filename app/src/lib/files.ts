/** Files: pick, save and open — Tauri dialogs in the desktop app, plain browser fallbacks otherwise. */
import { call, isTauri } from "./engine";

export interface Picked { path?: string; name: string; data?: string }

const toB64 = (buf: ArrayBuffer) => {
  let s = "";
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function fileToPicked(f: File): Promise<Picked> {
  return { name: f.name, data: toB64(await f.arrayBuffer()) };
}

export async function pickFiles(opts: { multiple?: boolean; extensions?: string[]; name?: string } = {}): Promise<Picked[]> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const r = await open({ multiple: opts.multiple ?? true, filters: opts.extensions ? [{ name: opts.name ?? "Files", extensions: opts.extensions }] : undefined });
    if (!r) return [];
    const list = Array.isArray(r) ? r : [r];
    return list.map((p) => ({ path: String(p), name: String(p).split(/[\\/]/).pop() || String(p) }));
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = opts.multiple ?? true;
    if (opts.extensions) input.accept = opts.extensions.map((e) => "." + e).join(",");
    input.onchange = async () => resolve(await Promise.all(Array.from(input.files || []).map(fileToPicked)));
    input.oncancel = () => resolve([]);
    input.click();
  });
}

/** Desktop: ask where to save and return the path. Browser: null (the result comes back as data). */
export async function saveTarget(defaultName: string, ext: string): Promise<string | null | false> {
  if (!isTauri) return null;
  const { save } = await import("@tauri-apps/plugin-dialog");
  const p = await save({ defaultPath: defaultName, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  return p ? String(p) : false;
}

export function downloadData(name: string, b64: string, mime = "application/octet-stream") {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function openPath(path: string) {
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("open_path", { path });
  }
}

export async function openAttachment(id: number) {
  if (isTauri) {
    const p = await call<string>("files.path", { id });
    await openPath(p);
  } else {
    window.open(`/file/${id}`, "_blank");
  }
}

export async function addFiles(entity: string, entityId: number, files: Picked[]) {
  const out = [];
  const paths = files.filter((f) => f.path).map((f) => f.path!);
  if (paths.length) out.push(...(await call<any[]>("files.add", { entity, entity_id: entityId, paths })));
  for (const f of files.filter((f) => f.data)) out.push(await call("files.addData", { entity, entity_id: entityId, name: f.name, data: f.data }));
  return out;
}

export async function openExternal(url: string) {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-shell");
    await open(url);
  } else window.open(url, "_blank", "noopener");
}
