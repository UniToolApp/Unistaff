import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-border bg-surface", className)} {...p} />;
}

export function CardHeader({ title, description, actions, className, icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <div className={cn("flex items-center gap-3 border-b border-border px-5 py-4", className)}>
      {icon && <span className="text-muted [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0 flex-1">
        <h3 className="text-[14.5px] font-semibold leading-snug">{title}</h3>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-[var(--pad)]", className)} {...p} />;
}

export function PageHeader({ title, subtitle, actions, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 border-b border-border pb-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-kufi text-[22px] font-bold leading-snug">{title}</h1>
          {subtitle && <p className="mt-1 text-[13.5px] text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, icon, tone = "neutral", onClick, hint, compact }: { compact?: boolean; label: ReactNode; value: ReactNode; icon?: ReactNode; tone?: "neutral" | "accent" | "warning" | "danger" | "success"; onClick?: () => void; hint?: ReactNode }) {
  const tones = { neutral: "bg-surface-2 text-muted", accent: "bg-accent-soft text-accent-strong", warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-danger", success: "bg-success-soft text-success" };
  return (
    <Card className={cn("flex items-center", compact ? "gap-3 px-3.5 py-3" : "gap-4 p-4", onClick && "u-lift cursor-default hover:border-border-strong")} onClick={onClick}
      role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={(e) => { if (onClick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onClick(); } }}>
      {icon && <span className={cn("grid shrink-0 place-items-center rounded-lg", compact ? "size-9 [&_svg]:size-[18px]" : "size-11 [&_svg]:size-5", tones[tone])}>{icon}</span>}
      <div className="min-w-0">
        <div className={cn("text-[12.5px] text-muted", compact ? "line-clamp-2 leading-snug" : "truncate")}>{label}</div>
        <div className={cn("tabular font-bold leading-tight", compact ? "text-[22px]" : "text-[28px]")}><bdi>{value}</bdi></div>
        {hint && <div className="text-[11.5px] text-muted">{hint}</div>}
      </div>
    </Card>
  );
}
