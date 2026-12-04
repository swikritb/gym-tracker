import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { signOut } from "@/features/auth/actions";
import { ProfileForm } from "@/features/auth/profile-form";
import { getProfile } from "@/services/profile";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile" />
      <Suspense fallback={<PageSkeleton label="Loading profile" />}>
        <Profile />
      </Suspense>
    </>
  );
}

async function Profile() {
  const profile = await getProfile();
  return (
    <div className="grid max-w-xl gap-4">
      <Card>
        <p className="label mb-1">Signed in as</p>
        <p className="mb-5 truncate font-semibold">{profile.email}</p>
        <ProfileForm displayName={profile.displayName ?? ""} timezone={profile.timezone} timezones={Intl.supportedValuesOf("timeZone")} />
      </Card>
      <form action={signOut}>
        <Button type="submit" variant="ghost" className="w-full sm:w-auto">
          Sign out
        </Button>
      </form>
    </div>
  );
}
