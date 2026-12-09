"use client";

import { Button } from "@/components/ui/button";
import { requestNotifications, useNotifyState } from "@/lib/pwa";

/** Profile row: turn on the "Rest over" notification. */
export function NotifySetting() {
  const state = useNotifyState();
  if (state === "unsupported") return null;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-semibold">Rest-timer alerts</p>
        <p className="mt-0.5 text-[13px] text-muted">
          {state === "granted"
            ? "On — you'll get a notification when rest is over and RepsLift isn't on screen."
            : state === "denied"
              ? "Blocked. Allow notifications for RepsLift in your phone's settings to turn them on."
              : state === "needs-install"
                ? "On iPhone, install the app first (Share → Add to Home Screen), then turn alerts on here."
                : "Get a notification when rest is over while you're in another app."}
        </p>
      </div>
      {state === "default" && (
        <Button variant="ghost" onClick={() => void requestNotifications()} className="min-h-11 w-full sm:w-auto">
          Turn on alerts
        </Button>
      )}
    </div>
  );
}
