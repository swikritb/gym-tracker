import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRightIcon, FlameIcon, ShieldIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { signOut } from "@/features/auth/actions";
import { InstallCard } from "@/features/pwa/install-card";
import { NotifySetting } from "@/features/pwa/notify-setting";
import { SignOutButton } from "@/features/pwa/sign-out-button";
import { ProfileForm } from "@/features/auth/profile-form";
import { isAdmin } from "@/services/admin";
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
  const [profile, admin] = await Promise.all([getProfile(), isAdmin()]);
  return (
    <div className="grid max-w-xl gap-4">
      <Card>
        <p className="label mb-1">Signed in as</p>
        <p className="mb-5 truncate font-semibold">{profile.email}</p>
        <ProfileForm displayName={profile.displayName ?? ""} timezone={profile.timezone} timezones={Intl.supportedValuesOf("timeZone")} />
      </Card>
      <Card className="flex flex-col gap-1 py-2 sm:py-2">
        {/* The streak calendar has no tab on phones. */}
        <Link href="/streak" className="flex min-h-12 items-center justify-between hover:text-accent md:hidden">
          <span className="flex items-center gap-2.5">
            <FlameIcon size={18} className="text-accent" /> Streak calendar
          </span>
          <ChevronRightIcon size={18} />
        </Link>
        <Link href="/password" className="flex min-h-12 items-center justify-between border-t border-line hover:text-accent md:border-t-0">
          Change password <ChevronRightIcon size={18} />
        </Link>
        {admin && (
          <Link href="/admin" className="flex min-h-12 items-center justify-between border-t border-line hover:text-accent">
            <span className="flex items-center gap-2.5">
              <ShieldIcon size={18} className="text-accent" /> Admin portal
            </span>
            <ChevronRightIcon size={18} />
          </Link>
        )}
      </Card>
      {/* Install + alerts; each hides itself where it doesn't apply. */}
      <Card className="flex flex-col gap-5 empty:hidden">
        <InstallCard variant="row" />
        <NotifySetting />
      </Card>
      <form action={signOut}>
        <SignOutButton />
      </form>
    </div>
  );
}
