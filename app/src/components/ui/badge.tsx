import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export type Tone = "neutral" | "accent" | "danger" | "warning" | "success";
const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted border-border",
  accent: "bg-accent-soft text-accent-strong border-accent/20",
  danger: "bg-danger-soft text-danger border-danger/20",
  warning: "bg-warning-soft text-warning border-warning/20",
  success: "bg-success-soft text-success border-success/20",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Colour for well-known option values. */
export function toneOf(v: unknown): Tone {
  const s = String(v ?? "");
  if (["active", "approved", "complete", "done", "completed", "excellent", "thanks", "appreciation", "praise", "bonus", "promotion", "morning"].includes(s)) return "success";
  if (["pending", "incomplete", "in_progress", "soon", "preparing", "notice", "late", "high", "sent", "evening", "both"].includes(s)) return "warning";
  if (["rejected", "warning", "penalty", "investigation", "absence", "interruption", "urgent", "overdue", "due", "weak", "suspended", "deceased", "unpaid", "salary_cut", "deduction"].includes(s)) return "danger";
  if (["retired", "transferred", "seconded", "resigned", "ended", "cancelled", "low"].includes(s)) return "neutral";
  return "accent";
}
