import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-4">
      <p className="label">404</p>
      <h1 className="font-display text-5xl">Wrong turn.</h1>
      <p className="text-muted">That page doesn’t exist.</p>
      <Link href="/" className={buttonClass("accent")}>
        Back to today
      </Link>
    </main>
  );
}
