"use client";

import { Button } from "@/components/ui/button";
import { clearLocal } from "@/features/local/store";
import { clearAppCaches } from "@/lib/pwa";

/** Sign out, first dropping the pages cached for offline use (they hold this account's data). */
export function SignOutButton() {
  return (
    <Button
      type="submit"
      variant="ghost"
      onClick={(e) => {
        const form = e.currentTarget.form;
        if (!form || form.dataset.cleared) return; // second pass: let it submit
        e.preventDefault();
        clearLocal();
        void clearAppCaches()
          .catch(() => {})
          .finally(() => {
            form.dataset.cleared = "1";
            form.requestSubmit(e.currentTarget);
          });
      }}
      className="w-full sm:w-auto"
    >
      Sign out
    </Button>
  );
}
