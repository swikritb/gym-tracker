"use client";

import { Button } from "@/components/ui/button";
import { clearLocal, pendingCount } from "@/features/local/store";
import { clearAppCaches } from "@/lib/pwa";

/** Sign out, first dropping the data and pages kept for offline use (they hold this account's data). */
export function SignOutButton() {
  return (
    <Button
      type="submit"
      variant="ghost"
      onClick={(e) => {
        const form = e.currentTarget.form;
        if (!form || form.dataset.cleared) return; // second pass: let it submit
        e.preventDefault();
        // Changes made offline that haven't reached the server would be lost.
        const unsent = pendingCount();
        if (
          unsent > 0 &&
          !window.confirm(
            `${unsent} change${unsent === 1 ? " hasn't" : "s haven't"} been saved to your account yet (no connection). Sign out and lose ${unsent === 1 ? "it" : "them"}?`,
          )
        )
          return;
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
