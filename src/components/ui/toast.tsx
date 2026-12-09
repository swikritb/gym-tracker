"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckIcon, TrophyIcon, XIcon } from "@/components/icons";
import { buzz } from "@/lib/haptics";
import { cn } from "./cn";

export type ToastMessage = {
  title: string;
  text: string;
  /** accent: an achievement (trophy); done: a plain confirmation; error: something failed. */
  tone?: "accent" | "done" | "error";
  /** e.g. Undo. The toast stays up longer when it has one. */
  action?: { label: string; onClick: () => void };
};

/** Small hook: one toast at a time, auto-dismissed. */
export function useToast(timeout = 3200) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: ToastMessage) => {
      if (timer.current) clearTimeout(timer.current);
      setToast(message);
      // Errors buzz; anything else is buzzed by the action that caused it, if at all.
      if (message.tone === "error") buzz([30, 50, 30]);
      timer.current = setTimeout(() => setToast(null), message.action ? Math.max(timeout, 6000) : timeout);
    },
    [timeout],
  );
  const dismiss = useCallback(() => setToast(null), []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { toast, show, dismiss };
}

/** `raised`: sits higher on phones, above a sticky bar at the bottom of the page. */
export function Toast({ toast, onDismiss, raised = false }: { toast: ToastMessage | null; onDismiss: () => void; raised?: boolean }) {
  return (
    <div
      aria-live="polite"
      className={cn(
        // While the keyboard is up (it covers the bottom on iPhone), toasts drop from the top.
        "pointer-events-none fixed inset-x-4 z-40 flex justify-center keyboard:top-[calc(env(safe-area-inset-top)+0.75rem)] keyboard:bottom-auto md:inset-x-auto md:right-7 md:bottom-7",
        raised ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      {toast && (
        <div
          role="status"
          className={cn(
            "pointer-events-auto flex w-full max-w-sm animate-toast items-center gap-3.5 rounded border bg-surface-solid/95 py-3 pr-2 pl-3 shadow-[0_20px_60px_-20px_var(--color-accent)]",
            toast.tone === "error" ? "border-danger" : "border-accent",
          )}
        >
          <span
            className={cn("grid size-10 shrink-0 place-items-center rounded-[3px]", toast.tone === "error" ? "bg-danger text-bg" : "bg-accent text-on-accent")}
          >
            {toast.tone === "error" ? <XIcon size={20} /> : toast.tone === "done" ? <CheckIcon size={20} /> : <TrophyIcon size={20} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("label block", toast.tone === "error" ? "text-danger" : "text-accent")}>{toast.title}</span>
            <span className="block truncate text-[15px] font-semibold">{toast.text}</span>
          </span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action!.onClick();
                onDismiss();
              }}
              className="min-h-10 shrink-0 rounded-[3px] px-3 text-sm font-semibold text-accent hover:bg-accent/10"
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid size-10 place-items-center text-muted">
            <XIcon size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
