import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { StreakView } from "@/features/streak/streak-view";

export const metadata: Metadata = { title: "Streak" };

export default function StreakPage() {
  return (
    <>
      <PageHeader title="Streak" subtitle="Rest days keep your streak alive. Only a skipped workout day breaks it." />
      <StreakView />
    </>
  );
}
