import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { NewPasswordForm } from "@/features/auth/auth-forms";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Change password" };

export default function PasswordPage({ searchParams }: PageProps<"/password">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading" />}>
      <Password searchParams={searchParams} />
    </Suspense>
  );
}

async function Password({ searchParams }: { searchParams: PageProps<"/password">["searchParams"] }) {
  const [{ reset }] = await Promise.all([searchParams, requireUser()]);
  return (
    <>
      <PageHeader
        title={reset ? "Set a new password" : "Change password"}
        subtitle={reset ? "You’re signed in from the reset link. Choose a new password." : undefined}
      />
      <Card className="max-w-xl">
        <NewPasswordForm />
      </Card>
    </>
  );
}
