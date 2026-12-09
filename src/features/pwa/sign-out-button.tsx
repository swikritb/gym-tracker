"use client";

import { Button } from "@/components/ui/button";
import { clearAppCaches } from "@/lib/pwa";

/** Sign out, first dropping the pages cached for offline use (they hold this account's data). */
export function SignOutButton() {
  return (
    <Button type="submit" variant="ghost" onClick={() => void clearAppCaches()} className="w-full sm:w-auto">
      Sign out
    </Button>
  );
}
