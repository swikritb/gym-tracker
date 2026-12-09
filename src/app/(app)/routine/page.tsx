import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { RoutineView } from "@/features/routine/routine-view";

export const metadata: Metadata = { title: "Routine" };

export default function RoutinePage() {
  return (
    <>
      <PageHeader title="Weekly routine" subtitle="Plan each day. Days with no exercises are rest days." />
      <RoutineView />
    </>
  );
}
