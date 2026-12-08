"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, requireUser } from "@/lib/supabase/server";
import { fromZodError, type FormState } from "@/lib/action-state";
import { safeTimezone } from "@/lib/dates";
import { OAUTH_TZ_COOKIE } from "@/lib/oauth";
import { requestOrigin, sendPasswordResetEmail } from "@/lib/request-origin";
import { forgotPasswordSchema, newPasswordSchema, profileSchema, signInSchema, signUpSchema } from "@/schemas/auth";

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      ok: false,
      message:
        error.code === "email_not_confirmed"
          ? "Confirm your email first — check your inbox."
          : error.code === "user_banned"
            ? "This account has been disabled. Contact the app admin."
            : "Wrong email or password.",
    };
  }
  redirect("/");
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
    timezone: formData.get("timezone") ?? undefined,
  });
  if (!parsed.success) return fromZodError(parsed.error);

  const origin = await requestOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/confirm`,
      data: { display_name: parsed.data.displayName, timezone: safeTimezone(parsed.data.timezone) },
    },
  });
  if (error) return { ok: false, message: error.message };

  // With email confirmation off, Supabase signs the user in immediately.
  if (data.session) redirect("/welcome");
  return { ok: true, message: "Check your email to confirm your account, then sign in." };
}

/** Starts "Continue with Google": sends the browser to Google, which returns to /auth/callback. */
export async function signInWithGoogle(formData: FormData) {
  const tz = safeTimezone(String(formData.get("timezone") ?? ""));
  (await cookies()).set(OAUTH_TZ_COOKIE, tz, { httpOnly: true, sameSite: "lax", secure: true, path: "/auth", maxAge: 600 });

  const origin = await requestOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = profileSchema.safeParse({ displayName: formData.get("displayName"), timezone: formData.get("timezone") });
  if (!parsed.success) return fromZodError(parsed.error);
  if (safeTimezone(parsed.data.timezone) !== parsed.data.timezone) {
    return { ok: false, fieldErrors: { timezone: ["Unknown timezone"] } };
  }
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName, timezone: parsed.data.timezone })
    .eq("id", userId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved" };
}

/** Emails a reset link. Always answers the same way, so it never reveals which emails have accounts. */
export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return fromZodError(parsed.error);

  const { error } = await sendPasswordResetEmail(parsed.data.email);
  if (error?.status === 429) {
    return { ok: false, message: "Too many reset emails were sent recently. Try again in an hour." };
  }
  return { ok: true, message: "If an account exists for that email, a reset link is on its way. It works once and expires in an hour." };
}

/** Sets a new password for the signed-in user (after a reset link, or from Profile). */
export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return fromZodError(parsed.error);

  const { supabase } = await requireUser();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      ok: false,
      message: error.code === "same_password" ? "Your new password must be different from your current one." : error.message,
    };
  }
  return { ok: true, message: "Password updated." };
}
