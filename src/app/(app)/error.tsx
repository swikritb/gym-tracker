"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card role="alert" className="mx-auto mt-10 max-w-md text-center">
      <p className="label mb-2 text-danger!">Something went wrong</p>
      <p className="mb-5 text-sm text-muted">
        {error.message.startsWith("Missing environment variable") ? error.message : "We couldn’t load this page. Check your connection and try again."}
      </p>
      <Button onClick={reset}>Try again</Button>
    </Card>
  );
}
