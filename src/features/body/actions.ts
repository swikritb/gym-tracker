"use server";

import { unstable_rethrow } from "next/navigation";
import { toUserMessage } from "@/lib/errors";
import { fromZodError, type FormState } from "@/lib/action-state";
import { addDays, todayIn } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import { bodyWeightSchema, deleteBodyWeightSchema } from "@/schemas/body-weight";
import { getProfile } from "@/services/profile";

/** Logs (or replaces) the body weight for a day (sent by the phone's change queue). */
export async function saveBodyWeight(input: { date: string; weightKg: number }): Promise<FormState> {
  const parsed = bodyWeightSchema.required({ date: true }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { date, weightKg } = parsed.data;
  try {
    const [{ supabase }, profile] = await Promise.all([requireUser(), getProfile()]);
    // A day after "tomorrow" anywhere is a clock problem, not a weigh-in.
    if (date > addDays(todayIn(profile.timezone), 1)) return { ok: false, fieldErrors: { date: ["That date is in the future."] } };
    const { error } = await supabase
      .from("body_weights")
      .upsert({ measured_on: date, weight_kg: weightKg, updated_at: new Date().toISOString() }, { onConflict: "user_id,measured_on" });
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, message: toUserMessage(e, "Couldn't save. Try again.") };
  }
  return { ok: true };
}

export async function deleteBodyWeight(date: string): Promise<{ ok: boolean; message?: string }> {
  const parsed = deleteBodyWeightSchema.safeParse({ date });
  if (!parsed.success) return { ok: false, message: "Invalid date" };
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("body_weights").delete().eq("measured_on", parsed.data.date);
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, message: toUserMessage(e, "Couldn't delete. Try again.") };
  }
  return { ok: true };
}
