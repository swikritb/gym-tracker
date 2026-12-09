import type { ComponentProps } from "react";
import { cn } from "./cn";

type Variant = "accent" | "ghost" | "danger" | "plain";

const VARIANTS: Record<Variant, string> = {
  accent:
    "bg-accent text-on-accent shadow-[0_8px_28px_-10px_color-mix(in_srgb,var(--color-accent)_55%,transparent)] hover:shadow-[0_10px_36px_-8px_var(--color-accent)]",
  ghost: "border border-line-strong bg-surface-solid/60 hover:border-accent/60",
  danger: "border border-danger/50 text-danger hover:bg-danger/10",
  plain: "text-muted hover:text-text",
};

export function buttonClass(variant: Variant = "accent", className?: string) {
  return cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-[3px] px-5 text-sm font-semibold transition-[transform,box-shadow,border-color,background-color] duration-150 active:scale-[0.97] active:brightness-110 disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    className,
  );
}

export function Button({ variant = "accent", className, type = "button", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function IconButton({ className, type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-[3px] text-muted transition-[color,background-color,transform] duration-150 hover:bg-accent/10 hover:text-accent active:scale-90 active:bg-accent/15 disabled:opacity-30",
        className,
      )}
      {...props}
    />
  );
}
