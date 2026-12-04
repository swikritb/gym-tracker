import type { ReactNode } from "react";
import { cn } from "./cn";

export function Chip({ children, tone = "line", className }: { children: ReactNode; tone?: "accent" | "line"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 rounded-[2px] px-2 font-mono text-[10px] tracking-[0.12em] uppercase",
        tone === "accent" ? "bg-accent text-on-accent" : "border border-line-strong text-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
