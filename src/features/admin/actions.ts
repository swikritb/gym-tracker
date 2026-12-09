"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { sendPasswordResetEmail } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/server";
import { isAdmin } from "@/services/admin";

export type AdminResult = { ok: boolean; message: string };

const BUCKET = "exercise-images";
const userIdSchema = z.uuid();
const NO_KEY = "Add SUPABASE_SECRET_KEY to the server environment to enable this.";

/**
 * Shared guard for every admin action: signed in, admin, valid target, and
 * never yourself (so an admin can't lock themselves out).
 */
type Guarded =
  | { ok: false; message: string }
  | { ok: true; supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]; userId: string; targetId: string };

async function guard(targetId: unknown): Promise<Guarded> {
  const { supabase, userId } = await requireUser();
  if (!(await isAdmin())) return { ok: false, message: "You don't have permission to do that." };
  const parsed = userIdSchema.safeParse(targetId);
  if (!parsed.success) return { ok: false, message: "Unknown user." };
  return { ok: true, supabase, userId, targetId: parsed.data };
}

async function run(fn: () => Promise<AdminResult>): Promise<AdminResult> {
  try {
    const res = await fn();
    if (res.ok) revalidatePath("/admin");
    return res;
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, message: e instanceof Error ? e.message : "Something went wrong. Try again." };
  }
}

export async function sendUserPasswordReset(targetId: string): Promise<AdminResult> {
  return run(async () => {
    const g = await guard(targetId);
    if (!g.ok) return g;
    const { data, error } = await g.supabase.rpc("admin_users");
    if (error) throw new Error(error.message);
    const email = data.find((u) => u.id === g.targetId)?.email;
    if (!email) return { ok: false, message: "That user has no email address." };
    const res = await sendPasswordResetEmail(email);
    if (res.error?.status === 429) return { ok: false, message: "Email limit reached. Try again in an hour." };
    if (res.error) throw new Error(res.error.message);
    return { ok: true, message: `Reset link sent to ${email}` };
  });
}

export async function setUserDisabled(targetId: string, disabled: boolean): Promise<AdminResult> {
  return run(async () => {
    const g = await guard(targetId);
    if (!g.ok) return g;
    if (g.targetId === g.userId) return { ok: false, message: "You can't disable your own account." };
    const admin = createAdminClient();
    if (!admin) return { ok: false, message: NO_KEY };
    // ~100 years = effectively until re-enabled.
    const { error } = await admin.auth.admin.updateUserById(g.targetId, { ban_duration: disabled ? "876000h" : "none" });
    if (error) throw new Error(error.message);
    return { ok: true, message: disabled ? "Account disabled" : "Account enabled" };
  });
}

export async function setUserAdmin(targetId: string, makeAdmin: boolean): Promise<AdminResult> {
  return run(async () => {
    const g = await guard(targetId);
    if (!g.ok) return g;
    if (g.targetId === g.userId) return { ok: false, message: "You can't change your own admin rights." };
    const admin = createAdminClient();
    if (!admin) return { ok: false, message: NO_KEY };
    const { error } = await admin.from("profiles").update({ is_admin: makeAdmin }).eq("id", g.targetId);
    if (error) throw new Error(error.message);
    return { ok: true, message: makeAdmin ? "Now an admin" : "Admin rights removed" };
  });
}

export async function deleteUserAccount(targetId: string): Promise<AdminResult> {
  return run(async () => {
    const g = await guard(targetId);
    if (!g.ok) return g;
    if (g.targetId === g.userId) return { ok: false, message: "You can't delete your own account here." };
    const admin = createAdminClient();
    if (!admin) return { ok: false, message: NO_KEY };

    // Photos aren't linked by foreign key, and Supabase won't delete a user
    // who still owns files, so empty their folder first (in pages of 1000).
    for (;;) {
      const { data: files, error: listError } = await admin.storage.from(BUCKET).list(g.targetId, { limit: 1000 });
      if (listError) throw new Error(`Couldn't list their photos: ${listError.message}`);
      if (!files.length) break;
      const { error: removeError } = await admin.storage.from(BUCKET).remove(files.map((f) => `${g.targetId}/${f.name}`));
      if (removeError) throw new Error(`Couldn't delete their photos: ${removeError.message}`);
    }

    // Deleting the auth user cascades to every table (on delete cascade).
    const { error } = await admin.auth.admin.deleteUser(g.targetId);
    if (error) throw new Error(error.message);
    return { ok: true, message: "Account deleted" };
  });
}
