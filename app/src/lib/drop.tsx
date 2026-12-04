import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DropOverlay } from "../components/shell/overlays";
import { isTauri } from "./engine";
import { fileToPicked, type Picked } from "./files";

type Handler = (files: Picked[]) => void;
const C = createContext<{ push: (h: Handler) => () => void }>(null!);

/** Files dragged in anywhere go to the innermost registered target (Arabic paths supported). */
export function DropProvider({ children }: { children: ReactNode }) {
  const stack = useRef<Handler[]>([]);
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  useEffect(() => {
    if (isTauri) {
      let un: (() => void) | undefined;
      void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
        un = await getCurrentWebview().onDragDropEvent((e) => {
          const top = stack.current[stack.current.length - 1];
          if (e.payload.type === "enter" || e.payload.type === "over") setOver(!!top);
          else if (e.payload.type === "leave") setOver(false);
          else if (e.payload.type === "drop") {
            setOver(false);
            if (top && e.payload.paths.length) top(e.payload.paths.map((p) => ({ path: p, name: p.split(/[\\/]/).pop() || p })));
          }
        });
      });
      return () => un?.();
    }
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; depth.current++; setOver(stack.current.length > 0); };
    const leave = (e: DragEvent) => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const overH = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      const top = stack.current[stack.current.length - 1];
      if (top) top(await Promise.all(Array.from(e.dataTransfer!.files).map(fileToPicked)));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overH);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragenter", enter); window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overH); window.removeEventListener("drop", drop); };
  }, []);
  const push = (h: Handler) => { stack.current.push(h); return () => { stack.current = stack.current.filter((x) => x !== h); }; };
  return <C.Provider value={{ push }}>{children}<DropOverlay show={over} /></C.Provider>;
}

export function useDropTarget(handler: Handler | null) {
  const { push } = useContext(C);
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!handler) return;
    return push((f) => ref.current?.(f));
  }, [!!handler]); // eslint-disable-line
}
