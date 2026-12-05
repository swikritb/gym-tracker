import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/layout/page-header";
import { todayIn, weekdayOf } from "@/lib/dates";
import { RoutineEditor } from "@/features/routine/routine-editor";
import { getProfile } from "@/services/profile";
import { getExercises, getRoutine } from "@/services/routine";

export const metadata: Metadata = { title: "Routine" };

export default function RoutinePage() {
  return (
    <>
      <PageHeader title="Weekly routine" subtitle="Plan each day. Days with no exercises are rest days." />
      <Suspense fallback={<PageSkeleton label="Loading routine" />}>
        <Routine />
      </Suspense>
    </>
  );
}

async function Routine() {
  const [profile, routine, library] = await Promise.all([getProfile(), getRoutine(), getExercises()]);

  // Photos are served from a stable, cacheable URL (app/photos/[...path]),
  // so the phone downloads each one once instead of on every visit.
  const imageUrls: Record<string, string> = {};
  for (const e of library) if (e.imagePath) imageUrls[e.imagePath] = `/photos/${e.imagePath}`;

  return <RoutineEditor routine={routine} library={library} imageUrls={imageUrls} todayWeekday={weekdayOf(todayIn(profile.timezone))} />;
}
