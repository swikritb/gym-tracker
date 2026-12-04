import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";

/** Whether the signed-in user is an admin (checked in the database). Memoised per request. */
export const isAdmin = cache(async (): Promise<boolean> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("is_admin");
  return !error && data === true;
});

/** For admin pages: non-admins get a 404, so the portal's existence isn't advertised. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!(await isAdmin())) notFound();
  return user;
}

export type AdminUser = {
  id: string;
  email: string | null;
  displayName: string | null;
  isAdmin: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  disabled: boolean;
  workouts: number;
  lastWorkoutOn: string | null;
};

/** Overview counts + every account (account info and activity counts only). */
export async function getAdminData() {
  const { supabase } = await requireAdmin();
  const [overview, users] = await Promise.all([supabase.rpc("admin_overview").single(), supabase.rpc("admin_users")]);
  if (overview.error) throw new Error(`Could not load overview: ${overview.error.message}`);
  if (users.error) throw new Error(`Could not load users: ${users.error.message}`);

  return {
    overview: {
      totalUsers: Number(overview.data.total_users),
      newUsers7d: Number(overview.data.new_users_7d),
      activeUsers7d: Number(overview.data.active_users_7d),
      workouts7d: Number(overview.data.workouts_7d),
      disabledUsers: Number(overview.data.disabled_users),
    },
    users: users.data.map(
      (u): AdminUser => ({
        id: u.id,
        email: u.email,
        displayName: u.display_name,
        isAdmin: u.is_admin,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at,
        disabled: u.disabled,
        workouts: Number(u.workouts),
        lastWorkoutOn: u.last_workout_on,
      }),
    ),
  };
}
