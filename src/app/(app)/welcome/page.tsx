import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { SetupWizard } from "@/features/onboarding/setup-wizard";
import { getProfile } from "@/services/profile";
import { getRoutine } from "@/services/routine";

export const metadata: Metadata = { title: "Set up your week" };

export default function WelcomePage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const [profile, routine] = await Promise.all([getProfile(), getRoutine()]);
  // The wizard is only for an empty week; afterwards everything lives on Routine.
  if (routine.some((d) => d.items.length > 0)) redirect("/");
  return <SetupWizard firstName={profile.displayName?.split(/\s+/)[0] ?? null} />;
}
