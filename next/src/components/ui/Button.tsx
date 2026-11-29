import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean };

const VARIANT: Record<Variant, string> = {
  primary: "bg-deep text-white hover:bg-royal",
  outline: "border border-deep text-deep hover:bg-pale",
  ghost: "text-deep hover:bg-pale",
  danger: "bg-red-700 text-white hover:bg-red-800",
};
const SIZE: Record<Size, string> = { sm: "px-3.5 py-1.5 text-xs", md: "px-5 py-2.5 text-sm", lg: "px-6 py-3 text-base" };

/** Tombol dasar design system. `loading` menonaktifkan tombol dan memberi aria-busy. */
export function Button({ variant = "primary", size = "md", loading = false, className, disabled, children, type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn("inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60", VARIANT[variant], SIZE[size], className)}
      {...rest}
    >
      {loading ? <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : null}
      {children}
    </button>
  );
}
