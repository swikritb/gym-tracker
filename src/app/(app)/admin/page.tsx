import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/card";
import { UserList } from "@/features/admin/user-list";
import { getAdminData, requireAdmin } from "@/services/admin";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading admin" />}>
      <Admin />
    </Suspense>
  );
}

async function Admin() {
  // 404 for anyone who isn't an admin.
  const [{ userId }, { overview, users }] = await Promise.all([requireAdmin(), getAdminData()]);

  return (
    <>
      <PageHeader title="Admin" subtitle="Accounts only — admins can’t see anyone’s workouts, routines or body weight." />
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="Users" value={overview.totalUsers} sub={`+${overview.newUsers7d} this week`} />
          <Tile label="Active · 7 days" value={overview.activeUsers7d} sub="logged a workout" />
          <Tile label="Workouts · 7 days" value={overview.workouts7d} sub="across all users" />
          <Tile label="Disabled" value={overview.disabledUsers} sub="can’t sign in" />
        </div>
        <Card aria-labelledby="users-h">
          <h2 id="users-h" className="mb-4 text-lg font-semibold sm:text-xl">
            Users
          </h2>
          <UserList users={users} currentUserId={userId} />
        </Card>
      </div>
    </>
  );
}

function Tile({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="label">{label}</p>
      <p className="mt-1.5 font-display text-4xl tabular-nums">{value}</p>
      <p className="mt-1 text-[13px] text-muted">{sub}</p>
    </Card>
  );
}
