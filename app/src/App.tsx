import { CircleArrowDown, X } from "lucide-react";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { EngineDown, Gestures, Palette, Shortcuts } from "./components/shell/overlays";
import { ErrorBoundary } from "./components/shell/ErrorBoundary";
import { Sidebar } from "./components/shell/Sidebar";
import { TitleBar } from "./components/shell/window";
import { Button } from "./components/ui/button";
import { SkeletonRows } from "./components/ui/misc";
import { TooltipLayer } from "./components/ui/tooltip";
import { api, onEngineState } from "./lib/engine";
import { useI18n } from "./lib/i18n";
import { useNav } from "./lib/navprefs";
import { useNotifier } from "./lib/notify";
import { useIdleLock, useLock } from "./lib/lock";
import { LockScreen } from "./components/shell/LockScreen";
import { pageDef } from "./lib/pages";
import { navigate, useRoute } from "./lib/router";
import { useSession } from "./lib/session";
import { hideSplash } from "./lib/splash";
import { useAutoUpdateCheck, useUpdateState } from "./lib/updates";
import { cn } from "./lib/utils";
import Dashboard from "./pages/Dashboard";

const PAGES: Record<string, React.LazyExoticComponent<(p: { route: string[] }) => React.ReactNode>> = {
  employees: lazy(() => import("./pages/Employees")),
  documents: lazy(() => import("./pages/Documents")),
  assignments: lazy(() => import("./pages/Assignments")),
  leaves: lazy(() => import("./pages/Leaves")),
  attendance: lazy(() => import("./pages/Attendance")),
  recognition: lazy(() => import("./pages/Recognition")),
  career: lazy(() => import("./pages/Career")),
  training: lazy(() => import("./pages/Training")),
  files: lazy(() => import("./pages/Files")),
  payroll: lazy(() => import("./pages/Payroll")),
  advances: lazy(() => import("./pages/Advances")),
  tasks: lazy(() => import("./pages/Tasks")),
  archive: lazy(() => import("./pages/Archive")),
  reports: lazy(() => import("./pages/Reports")),
  users: lazy(() => import("./pages/Users")),
  settings: lazy(() => import("./pages/Settings")),
  updates: lazy(() => import("./pages/Updates")),
};

export default function App() {
  const session = useSession();
  const [down, setDown] = useState<string | null>(null);
  const [version, setVersion] = useState("");
  useEffect(() => onEngineState((isDown, detail) => { if (isDown) setDown(detail ?? "engine"); }), []);
  useEffect(() => { api.info().then((i: any) => setVersion(i.version)).catch(() => undefined); }, []);
  useEffect(() => { if (session.ready || down) hideSplash(); }, [session.ready, down]);
  const stopped = down ?? (session.ready && !session.user && !session.locked ? session.failed ?? "engine" : null);
  if (stopped) return <><TitleBar version={version} /><EngineDown detail={stopped} onRestarted={() => { setDown(null); session.refresh().catch(() => undefined); }} /></>;
  if (!session.ready) return null;
  if (session.locked) return <><TitleBar version={version} /><LockScreen /></>;
  return <Shell version={version} />;
}

function Shell({ version }: { version: string }) {
  const route = useRoute();
  const nav = useNav();
  const session = useSession();
  const { can } = session;
  const { t } = useI18n();
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [badges, setBadges] = useState<Record<string, number>>({});
  const upd = useUpdateState();
  const [hideBanner, setHideBanner] = useState(false);
  useAutoUpdateCheck();
  useNotifier();
  useIdleLock();
  const lockNow = useLock();
  const page = route[0] || "dashboard";
  const def = pageDef(page);
  const allowed = !def || can(def.perm);
  const routeKey = route.join("/");
  const mainRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [routeKey]);
  useEffect(() => {
    let alive = true;
    const poll = () => api.navBadges().then((b) => alive && setBadges(b)).catch(() => undefined);
    void poll();
    const id = setInterval(poll, 8000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  useEffect(() => { if (!def && page !== "dashboard") navigate("dashboard"); }, [def, page]);

  const { position, size } = nav.prefs;
  const slim = position !== "top" || size === "auto" || nav.focus;
  const Page = PAGES[page];
  const content = !allowed ? <Dashboard route={route} /> : page === "dashboard" || !Page ? <Dashboard route={route} /> : <Page route={route} />;
  return (
    <div className="flex h-full flex-col">
      <TooltipLayer />
      {slim && <TitleBar version={version} />}
      <div className={cn("flex min-h-0 flex-1", { start: "flex-row", end: "flex-row-reverse", top: "flex-col", bottom: "flex-col" }[position])}>
        <Sidebar active={page} badges={badges} version={version} update={upd.available} onSearch={() => setPalette(true)} />
        <main ref={mainRef} style={{ viewTransitionName: "main" } as CSSProperties}
          className="relative min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
          {upd.available && !hideBanner && page !== "updates" && (
            <div className="u-fade-up mx-auto mt-4 flex w-full max-w-[1680px] items-center gap-3 px-6 lg:px-8 2xl:px-12">
              <div className="flex flex-1 items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft px-4 py-2.5 text-[13px] text-accent-strong">
                <CircleArrowDown className="size-4" />
                <span className="flex-1">{t("upd.banner", { v: upd.version ?? "" })}</span>
                <Button size="sm" variant="primary" onClick={() => navigate("updates")}>{t("upd.view")}</Button>
                <button type="button" aria-label={t("a.close")} onClick={() => setHideBanner(true)}><X className="size-4" /></button>
              </div>
            </div>
          )}
          <div key={route.slice(0, 2).join("/")} className={cn("u-page mx-auto w-full max-w-[1680px] px-6 py-6 lg:px-8 lg:py-8 2xl:px-12")}
            style={{ paddingBottom: "calc(var(--dock-h) + 2rem)" }}>
            <ErrorBoundary><Suspense fallback={<SkeletonRows />}>{content}</Suspense></ErrorBoundary>
          </div>
        </main>
      </div>
      <Gestures onPalette={() => setPalette(true)} onHelp={() => setHelp(true)} onLock={session.pin ? () => void lockNow() : undefined} />
      <Palette open={palette} onClose={() => setPalette(false)} />
      <Shortcuts open={help} onClose={() => setHelp(false)} />
    </div>
  );
}
