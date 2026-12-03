import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex animate-rise flex-wrap items-end justify-between gap-4 md:mb-8">
      <div>
        <h1 className="font-display text-[clamp(34px,8vw,52px)]">{title}</h1>
        {subtitle && <p className="mt-2.5 text-[15px] text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
