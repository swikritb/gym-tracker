import Link from "next/link";
import { BarbellIcon } from "@/components/icons";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="mb-8 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-[3px] border border-accent/55 text-accent">
          <BarbellIcon size={24} strokeWidth={1.8} />
        </span>
        <span className="font-display text-2xl">RepsLift</span>
      </div>
      {children}
      <p className="mt-10 flex gap-4 text-[13px] text-muted">
        <Link href="/privacy" className="-my-3 inline-block py-3 hover:text-accent">
          Privacy
        </Link>
        <Link href="/terms" className="-my-3 inline-block py-3 hover:text-accent">
          Terms
        </Link>
      </p>
    </main>
  );
}
