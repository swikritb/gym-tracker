import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { TodaySetup } from "@/features/onboarding/today-setup";
import { todayIn, weekdayOf } from "@/lib/dates";
import { getProfile } from "@/services/profile";
import { getRoutine } from "@/services/routine";

export const metadata: Metadata = { title: "Set up today’s workout" };

export default function WelcomePage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const [profile, routine] = await Promise.all([getProfile(), getRoutine()]);
  // Only for an empty week; afterwards everything lives on Routine.
  if (routine.some((d) => d.items.length > 0)) redirect("/");
  return <TodaySetup firstName={profile.displayName?.split(/\s+/)[0] ?? null} weekday={weekdayOf(todayIn(profile.timezone))} />;
}
