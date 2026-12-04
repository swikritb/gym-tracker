"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TrophyIcon, XIcon } from "@/components/icons";
import { cn } from "./cn";

export type ToastMessage = { title: string; text: string; tone?: "accent" | "error" };

/** Small hook: one toast at a time, auto-dismissed. */
export function useToast(timeout = 3200) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: ToastMessage) => {
      if (timer.current) clearTimeout(timer.current);
      setToast(message);
      timer.current = setTimeout(() => setToast(null), timeout);
    },
    [timeout],
  );
  const dismiss = useCallback(() => setToast(null), []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { toast, show, dismiss };
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center md:inset-x-auto md:right-7 md:bottom-7">
      {toast && (
        <div
          role="status"
          className={cn(
            "pointer-events-auto flex w-full max-w-sm animate-toast items-center gap-3.5 rounded border bg-surface-solid/95 py-3 pr-2 pl-3 shadow-[0_20px_60px_-20px_var(--color-accent)]",
            toast.tone === "error" ? "border-danger" : "border-accent",
          )}
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-[3px]",
              toast.tone === "error" ? "bg-danger text-bg" : "bg-accent text-on-accent",
            )}
          >
            {toast.tone === "error" ? <XIcon size={20} /> : <TrophyIcon size={20} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("label block", toast.tone === "error" ? "text-danger" : "text-accent")}>{toast.title}</span>
            <span className="block truncate text-[15px] font-semibold">{toast.text}</span>
          </span>
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid size-10 place-items-center text-muted">
            <XIcon size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
