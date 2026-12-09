import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-4 flex animate-rise flex-wrap items-end justify-between gap-4 md:mb-8">
      <div>
        <h1 className="font-display text-[clamp(30px,8vw,52px)]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted md:mt-2.5 md:text-[15px]">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
