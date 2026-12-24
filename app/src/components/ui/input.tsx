import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

const base = "w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-fg transition-colors placeholder:text-muted focus:border-accent focus:outline-none " +
  "focus:ring-2 focus:ring-ring/40 disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/30";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, ...p }, ref) => <input ref={ref} aria-invalid={invalid || undefined} className={cn(base, "h-9", className)} {...p} />,
);
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  ({ className, invalid, ...p }, ref) => <textarea ref={ref} aria-invalid={invalid || undefined} className={cn(base, "min-h-20 py-2 leading-relaxed", className)} {...p} />,
);
Textarea.displayName = "Textarea";

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd dir="ltr" className={cn("rounded border border-border bg-surface-2 px-1.5 py-px font-sans text-2xs text-muted", className)}>{children}</kbd>;
}
