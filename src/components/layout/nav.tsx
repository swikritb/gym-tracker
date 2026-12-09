"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ComponentType } from "react";
import { BarbellIcon, CalendarIcon, ChartIcon, FlameIcon, HomeIcon, ScaleIcon, UserIcon } from "@/components/icons";
import { cn } from "@/components/ui/cn";

type NavItem = { href: string; label: string; Icon: ComponentType<{ size?: number }>; desktopOnly?: boolean };

const ITEMS: NavItem[] = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/routine", label: "Routine", Icon: CalendarIcon },
  { href: "/progress", label: "Progress", Icon: ChartIcon },
  { href: "/body", label: "Body", Icon: ScaleIcon },
  // Phones keep five tabs; the streak is one tap away from its card on Home.
  { href: "/streak", label: "Streak", Icon: FlameIcon, desktopOnly: true },
  { href: "/profile", label: "Profile", Icon: UserIcon },
];
const MOBILE_ITEMS = ITEMS.filter((i) => !i.desktopOnly);

type IsActive = (href: string) => boolean;
const NONE: IsActive = () => false;

function useIsActive(): IsActive {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
}

// Pages with a date in the URL (/day/…) aren't known at build time, so the path
// is only read inside Suspense; until then the bars show with no tab marked.
function ActiveRail() {
  return <Rail isActive={useIsActive()} />;
}
function ActiveBottomNav() {
  return <Bottom isActive={useIsActive()} />;
}

/** Desktop: vertical rail on the left. */
export function SideRail() {
  return (
    <Suspense fallback={<Rail isActive={NONE} />}>
      <ActiveRail />
    </Suspense>
  );
}

/** Mobile: thumb-reachable tab bar, respects the iPhone home indicator. */
export function BottomNav() {
  return (
    <Suspense fallback={<Bottom isActive={NONE} />}>
      <ActiveBottomNav />
    </Suspense>
  );
}

function Rail({ isActive }: { isActive: IsActive }) {
  return (
    <aside
      aria-label="Primary"
      className="sticky top-0 hidden h-dvh w-[84px] shrink-0 flex-col items-center gap-1.5 border-r border-line bg-bg/55 py-6 backdrop-blur-md md:flex"
    >
      <Link href="/" aria-label="RepsLift home" className="mb-6 grid size-10 place-items-center rounded-[3px] border border-accent/55 text-accent">
        <BarbellIcon size={22} strokeWidth={1.8} />
      </Link>
      <nav className="flex w-full flex-col gap-1 px-3">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center gap-1.5 rounded py-2.5 font-mono text-[9.5px] tracking-[0.12em] uppercase transition-colors",
                active ? "bg-accent/8 text-text [&_svg]:text-accent" : "text-muted hover:bg-text/4 hover:text-text",
              )}
            >
              {active && <span className="absolute top-2.5 bottom-2.5 -left-3 w-0.5 bg-accent shadow-[0_0_12px_var(--color-accent)]" />}
              <Icon size={20} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function Bottom({ isActive }: { isActive: IsActive }) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] keyboard:hidden md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {MOBILE_ITEMS.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-accent" : "text-muted active:text-text",
                )}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)]" />}
                <span className="transition-transform duration-150 group-active:scale-90">
                  <Icon size={22} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
