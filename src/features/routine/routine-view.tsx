"use client";

import { useMemo } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { routineDays } from "@/features/local/derive";
import { LocalGate, useToday } from "@/features/local/local-gate";
import { usePhotoUrls } from "@/features/local/photos";
import type { Replica } from "@/features/local/types";
import { weekdayOf } from "@/lib/dates";
import { RoutineEditor } from "./routine-editor";

/** The Routine page, from the phone's copy of the data (works offline). */
export function RoutineView() {
  return <LocalGate fallback={<PageSkeleton label="Loading routine" />}>{(r) => <Routine replica={r} />}</LocalGate>;
}

function Routine({ replica }: { replica: Replica }) {
  const today = useToday(replica.profile.timezone);
  const routine = useMemo(() => routineDays(replica), [replica]);
  // Photos: a stable, cacheable URL (app/photos/[...path]) so the phone downloads
  // each once and has it offline — or, not uploaded yet, the copy on the phone.
  const imageUrls = usePhotoUrls(replica.exercises.flatMap((e) => (e.imagePath ? [e.imagePath] : [])));
  return <RoutineEditor routine={routine} library={replica.exercises} imageUrls={imageUrls} todayWeekday={weekdayOf(today)} />;
}
