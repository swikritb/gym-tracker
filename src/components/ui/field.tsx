import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export const inputClass =
  "h-12 w-full rounded-[3px] border border-line-strong bg-bg/60 px-3.5 text-base text-text placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none aria-invalid:border-danger";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const errorId = `${htmlFor}-error`;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      {children}
      {error?.length ? (
        <p id={errorId} className="text-[13px] text-danger">
          {error[0]}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function FormMessage({ ok, message }: { ok: boolean; message?: string }) {
  if (!message) return null;
  return (
    <p role={ok ? "status" : "alert"} className={cn("text-sm", ok ? "text-accent" : "text-danger")}>
      {message}
    </p>
  );
}
