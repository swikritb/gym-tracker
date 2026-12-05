import Link from "next/link";
import { BarbellIcon } from "@/components/icons";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))]">
      <Link href="/" className="mb-10 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-[3px] border border-accent/55 text-accent">
          <BarbellIcon size={24} strokeWidth={1.8} />
        </span>
        <span className="font-display text-2xl">RepsLift</span>
      </Link>
      <article className="grid gap-4 leading-relaxed text-muted [&_h1]:font-display [&_h1]:text-4xl [&_h1]:text-text [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-text [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </article>
    </main>
  );
}
