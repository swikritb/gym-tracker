import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/supabase/server";
import { safeTimezone, toDateStringIn } from "@/lib/dates";
import type { DateString, Profile } from "@/types/domain";

export type ProfileWithStart = Profile & { startDate: DateString };

/** The signed-in user's profile. Memoised per request. */
export const getProfile = cache(async (): Promise<ProfileWithStart> => {
  const { supabase, userId, email } = await requireUser();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, timezone, created_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);

  const timezone = safeTimezone(data?.timezone);
  return {
    id: userId,
    displayName: data?.display_name ?? null,
    timezone,
    email,
    startDate: toDateStringIn(data ? new Date(data.created_at) : new Date(), timezone),
  };
});
