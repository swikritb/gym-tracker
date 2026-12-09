"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { XIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { promptInstall, useInstallState } from "@/lib/pwa";

const DISMISSED = "repslift:install-dismissed";
const subscribe = () => () => {};

/**
 * "Install the app": Chrome/Android get a real install button; iPhone gets the
 * Share → Add to Home Screen steps. `banner` (Home) can be dismissed for good;
 * `row` (Profile) is always there until the app is installed.
 */
export function InstallCard({ variant }: { variant: "banner" | "row" }) {
  const state = useInstallState();
  const dismissedStored = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(DISMISSED) === "1",
    () => true,
  );
  const [dismissed, setDismissed] = useState(false);
  if (state === "installed" || state === "unsupported") return null;
  if (variant === "banner" && (dismissedStored || dismissed)) return null;

  const text =
    state === "ios"
      ? "iPhone installs apps from the browser's Share menu — here's how:"
      : "Opens full-screen, works offline and keeps your screen on mid-workout.";

  return (
    <div className={variant === "banner" ? "card flex animate-rise items-start gap-3 p-4 md:col-span-12" : "flex flex-col gap-3"}>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install RepsLift</p>
        <p className="mt-0.5 text-[13px] text-muted">{text}</p>
        {state === "ios" && <IosSteps />}
        {state === "prompt" && (
          <Button onClick={() => void promptInstall()} className="mt-3 min-h-11 w-full sm:w-auto">
            Install app
          </Button>
        )}
      </div>
      {variant === "banner" && (
        <button
          type="button"
          aria-label="Don't show again"
          onClick={() => {
            localStorage.setItem(DISMISSED, "1");
            setDismissed(true);
          }}
          className="-mt-1 -mr-1 grid size-11 shrink-0 place-items-center text-muted hover:text-text"
        >
          <XIcon size={18} />
        </button>
      )}
    </div>
  );
}

/** Numbered steps; the Share button is in the browser, a site can't open it. */
function IosSteps() {
  const inApp = typeof navigator !== "undefined" && /FBAN|FBAV|Instagram|GSA\/|Line\//.test(navigator.userAgent);
  return (
    <ol className="mt-3 grid gap-2.5 text-[13px] text-muted">
      {inApp && (
        <li className="rounded-[3px] border border-accent/50 px-3 py-2 text-text">
          You’re inside another app’s browser. Open <b className="font-semibold">repslift.vercel.app</b> in Safari first.
        </li>
      )}
      <Step n={1}>
        Tap the <b className="font-semibold text-text">Share</b> button <ShareGlyph /> in Safari’s toolbar — at the{" "}
        <b className="font-semibold text-text">bottom of the screen</b> (scroll up a little if it’s hidden).
      </Step>
      <Step n={2}>
        Scroll down the list and tap <b className="font-semibold text-text">Add to Home Screen</b>.
      </Step>
      <Step n={3}>
        Tap <b className="font-semibold text-text">Add</b>. RepsLift appears on your home screen.
      </Step>
    </ol>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="grid size-5 shrink-0 place-items-center rounded-full border border-line-strong font-mono text-[11px] text-text">{n}</span>
      <span>{children}</span>
    </li>
  );
}

/** iOS share icon (square with an up arrow). */
function ShareGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="inline -translate-y-px text-accent"
      aria-label="the Share button"
    >
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
