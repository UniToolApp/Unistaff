import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-border bg-surface", className)} {...p} />;
}

export function CardHeader({ title, description, actions, className, icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <div className={cn("flex min-h-[54px] justify-between gap-4 border-b border-border px-5 py-3", description ? "items-start" : "items-center", className)}>
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2.5 text-base font-semibold text-fg">{icon && <span className="text-muted [&_svg]:size-4">{icon}</span>}{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 border-b border-border pb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold leading-snug text-fg">{title}</h1>
          {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/** Key figures in one bar, divided by hairlines. Cells share the width and wrap. */
export function StatBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap gap-px overflow-hidden rounded-lg border border-border bg-border", className)}>{children}</div>;
}

/** One figure of a StatBar. With `onClick` it opens the page behind the figure. */
export function StatCell({ label, value, hint, tone, onClick }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: "warning" | "danger" | "success"; onClick?: () => void }) {
  const cls = cn("min-w-0 flex-1 basis-[150px] bg-surface px-4 py-3 text-start", onClick && "transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2");
  const body = <>
    <div className="truncate text-xs text-muted">{label}</div>
    <div className={cn("tabular mt-0.5 text-xl font-semibold leading-7", tone && { warning: "text-warning", danger: "text-danger", success: "text-success" }[tone])}><bdi>{value}</bdi></div>
    {hint && <div className="truncate text-2xs text-muted">{hint}</div>}
  </>;
  return onClick ? <button type="button" onClick={onClick} className={cls}>{body}</button> : <div className={cls}>{body}</div>;
}
