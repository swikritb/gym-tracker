import { Suspense } from "react";
import { BottomNav, SideRail } from "@/components/layout/nav";
import { requireUser } from "@/lib/supabase/server";
import { KeyboardWatcher } from "@/components/layout/keyboard-watcher";
import { PullToRefresh } from "@/components/layout/pull-to-refresh";
import { PwaManager } from "@/features/pwa/pwa-manager";
import { SyncStatus } from "@/features/workout/sync-status";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Suspense fallback={null}>
        <Sync />
      </Suspense>
      <PullToRefresh />
      <KeyboardWatcher />
      <SideRail />
      <main
        id="main"
        className="mx-auto w-full max-w-[1320px] min-w-0 flex-1 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] [body:has(#sync-bar)_&]:pt-[calc(2.75rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:px-10 md:pt-9 md:pb-16"
      >
        {children}
      </main>
      <BottomNav />
    </div>
  );
}

/** Starts the phone's data store (offline use, queued changes) on every app page. */
async function Sync() {
  const { userId } = await requireUser();
  return (
    <>
      <SyncStatus userId={userId} />
      <PwaManager userId={userId} />
    </>
  );
}
