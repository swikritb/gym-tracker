import { BottomNav, SideRail } from "@/components/layout/nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <SideRail />
      <main
        id="main"
        className="mx-auto w-full max-w-[1320px] min-w-0 flex-1 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:px-10 md:pt-9 md:pb-16"
      >
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
