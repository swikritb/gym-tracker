import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/supabase/server";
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
  const [{ supabase }, profile, routine, library] = await Promise.all([requireUser(), getProfile(), getRoutine(), getExercises()]);

  // Photos live in a private bucket: sign them in one batch request.
  const paths = library.flatMap((e) => (e.imagePath ? [e.imagePath] : []));
  const imageUrls: Record<string, string> = {};
  if (paths.length) {
    const { data } = await supabase.storage.from("exercise-images").createSignedUrls(paths, 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) imageUrls[s.path] = s.signedUrl;
  }

  return <RoutineEditor routine={routine} library={library} imageUrls={imageUrls} todayWeekday={weekdayOf(todayIn(profile.timezone))} />;
}
