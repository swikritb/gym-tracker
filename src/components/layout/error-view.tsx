"use client";

import Link from "next/link";
import { useOnline } from "@/lib/use-online";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Shared "something went wrong" panel for error boundaries. */
export function ErrorView({ error, retry, homeHref = "/" }: { error: unknown; retry: () => void; homeHref?: string }) {
  const online = useOnline();
  const message = error instanceof Error && error.message.startsWith("Missing environment variable") ? error.message : null;
  return (
    <Card role="alert" className="mx-auto mt-10 max-w-md text-center">
      <p className="label mb-2 text-danger!">{online ? "Something went wrong" : "You’re offline"}</p>
      <p className="mb-5 text-sm text-muted">
        {message ?? (online ? "We couldn’t load this page. Try again in a moment." : "Check your signal, then try again.")}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={retry}>Try again</Button>
        <Link href={homeHref} className={buttonClass("ghost")}>
          Go home
        </Link>
      </div>
    </Card>
  );
}
