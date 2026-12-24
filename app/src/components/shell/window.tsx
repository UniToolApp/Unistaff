import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { isTauri } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { BrandMark } from "../BrandMark";

async function win() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

export function useMaximized() {
  const [max, setMax] = useState(false);
  useEffect(() => {
    if (!isTauri) return;
    let un: (() => void) | undefined;
    void win().then(async (w) => {
      setMax(await w.isMaximized());
      un = await w.onResized(async () => setMax(await w.isMaximized()));
    });
    return () => un?.();
  }, []);
  return max;
}

/** Minimise / maximise-restore / close, drawn by the app, always on the physical right edge, close outermost. No close animation. */
export function WindowControls({ height = 56, light }: { height?: number; light?: boolean }) {
  const { t } = useI18n();
  const max = useMaximized();
  if (!isTauri) return null;
  const btn = cn("grid w-[46px] place-items-center transition-colors duration-150 [&_svg]:size-4",
    light ? "text-sidebar-fg hover:bg-black/5" : "text-sidebar-fg hover:bg-white/10");
  return (
    <div dir="ltr" className="chrome flex shrink-0 self-stretch" style={{ height }}>
      <button className={btn} aria-label={t("win.min")} title={t("win.min")} onClick={() => void win().then((w) => w.minimize())}><Minus strokeWidth={1.5} /></button>
      <button className={btn} aria-label={max ? t("win.restore") : t("win.max")} title={max ? t("win.restore") : t("win.max")}
        onClick={() => void win().then((w) => w.toggleMaximize())}>
        {max ? <Copy strokeWidth={1.5} className="!size-3.5 -scale-x-100" /> : <Square strokeWidth={1.5} className="!size-3.5" />}
      </button>
      <button className={cn(btn, "hover:!bg-[#c42b1c] hover:!text-white")} aria-label={t("win.close")} title={t("win.close")}
        onClick={() => void win().then((w) => w.close())}><X strokeWidth={1.5} /></button>
    </div>
  );
}

/** Slim 32 px title bar (when the navigation is not on top, auto-hides, or in focus mode). Name and version on the left, buttons on the right. */
export function TitleBar({ version }: { version?: string }) {
  if (!isTauri) return null;
  return (
    <div dir="ltr" data-tauri-drag-region className="chrome relative z-[60] flex h-8 shrink-0 items-center bg-sidebar ps-3 text-sidebar-fg"
      style={{ borderBottom: "1px solid var(--sidebar-line)" }}>
      <span data-tauri-drag-region className="flex items-center gap-2 font-display text-xs font-semibold text-sidebar-strong"><BrandMark className="pointer-events-none size-4" />UniStaff</span>
      {version && <span data-tauri-drag-region className="ms-2 text-2xs text-sidebar-muted">v{version}</span>}
      <div data-tauri-drag-region className="h-full flex-1" />
      <WindowControls height={32} />
    </div>
  );
}
