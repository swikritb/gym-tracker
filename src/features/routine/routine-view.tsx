"use client";

import { useMemo } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { routineDays } from "@/features/local/derive";
import { LocalGate, useToday } from "@/features/local/local-gate";
import type { Replica } from "@/features/local/types";
import { weekdayOf } from "@/lib/dates";
import { RoutineEditor } from "./routine-editor";

/** The Routine page, from the phone's copy of the data (works offline, except photos and new exercises). */
export function RoutineView() {
  return <LocalGate fallback={<PageSkeleton label="Loading routine" />}>{(r) => <Routine replica={r} />}</LocalGate>;
}

function Routine({ replica }: { replica: Replica }) {
  const today = useToday(replica.profile.timezone);
  const routine = useMemo(() => routineDays(replica), [replica]);
  // Photos are served from a stable, cacheable URL (app/photos/[...path]),
  // so the phone downloads each one once instead of on every visit.
  const imageUrls = useMemo(() => {
    const urls: Record<string, string> = {};
    for (const e of replica.exercises) if (e.imagePath) urls[e.imagePath] = `/photos/${e.imagePath}`;
    return urls;
  }, [replica.exercises]);
  return <RoutineEditor routine={routine} library={replica.exercises} imageUrls={imageUrls} todayWeekday={weekdayOf(today)} />;
}
