import type { ReactNode } from "react";
import { cn } from "./cn";

export function Spinner({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-sm text-muted-purple", className)}>
      <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-r-transparent" />
      <span>{label}</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-lg bg-pale", className)} />;
}

export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-dashed border-soft-lilac bg-white/60 px-6 py-10 text-center">
      <p className="font-display text-xl text-royal">{title}</p>
      {description ? <p className="mt-2 text-sm text-muted-purple">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", tone === "accent" ? "bg-deep text-white" : "bg-pale text-deep")}>{children}</span>;
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4", className)}>{children}</div>;
}
