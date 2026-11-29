import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; name: string; hint?: ReactNode; error?: ReactNode };

/** Label + input + petunjuk + galat, terhubung lewat aria-describedby / aria-invalid. */
export function Field({ label, name, hint, error, id, className, ...rest }: Props) {
  const fid = id ?? `f-${name}`, hid = hint ? `${fid}-hint` : undefined, eid = error ? `${fid}-err` : undefined;
  return (
    <div className="grid gap-1.5 text-left">
      <label htmlFor={fid} className="text-sm font-semibold text-midnight">{label}</label>
      <input
        id={fid}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hid, eid].filter(Boolean).join(" ") || undefined}
        className={cn("w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-midnight outline-none transition-colors focus-visible:border-primary", error ? "border-red-600" : "border-soft-lilac", className)}
        {...rest}
      />
      {hint ? <p id={hid} className="text-xs text-muted-purple">{hint}</p> : null}
      {error ? <p id={eid} className="text-xs font-medium text-red-700">{error}</p> : null}
    </div>
  );
}
