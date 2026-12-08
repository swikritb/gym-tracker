import { type NextRequest, NextResponse } from "next/server";
import { OAUTH_TZ_COOKIE } from "@/lib/oauth";
import { safeTimezone } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** A Google account that signed in for the first time within this window counts as new. */
const NEW_USER_MS = 10 * 60 * 1000;

/** Google sign-in returns here with ?code=… (or ?error=… when cancelled or refused). */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const url = request.nextUrl.clone();
  url.search = "";

  const fail = (reason: string) => {
    url.pathname = "/login";
    url.searchParams.set("error", reason);
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: OAUTH_TZ_COOKIE, path: "/auth" });
    return res;
  };

  if (!code) {
    const description = searchParams.get("error_description") ?? "";
    return fail(/banned/i.test(description) ? "disabled" : "google");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return fail(error?.code === "user_banned" ? "disabled" : "google");

  // New Google users: store the device timezone (captured before leaving for
  // Google) so "today" matches their clock, then send them to the setup wizard.
  const isNew = Date.now() - new Date(data.user.created_at).getTime() < NEW_USER_MS;
  if (isNew) {
    const tz = safeTimezone(request.cookies.get(OAUTH_TZ_COOKIE)?.value);
    if (tz !== "UTC") await supabase.from("profiles").update({ timezone: tz }).eq("id", data.user.id);
  }

  url.pathname = isNew ? "/welcome" : "/";
  const res = NextResponse.redirect(url);
  res.cookies.delete({ name: OAUTH_TZ_COOKIE, path: "/auth" });
  return res;
}
