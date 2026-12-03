import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("card p-5 sm:p-6", className)} {...props} />;
}

export function CardHeader({ title, titleId, action }: { title: ReactNode; titleId?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 id={titleId} className="text-lg font-semibold sm:text-xl">
        {title}
      </h2>
      {action}
    </div>
  );
}
