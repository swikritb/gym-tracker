"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { fromZodError, type FormState } from "@/lib/action-state";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import { bodyWeightSchema, deleteBodyWeightSchema } from "@/schemas/body-weight";
import { getProfile } from "@/services/profile";

/** Logs (or replaces) the body weight for a day. */
export async function logBodyWeight(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = bodyWeightSchema.safeParse({
    date: formData.get("date"),
    weightKg: String(formData.get("weightKg") ?? "").trim().replace(",", ".") || undefined,
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const { date, weightKg } = parsed.data;

  try {
    const [{ supabase }, profile] = await Promise.all([requireUser(), getProfile()]);
    if (date > todayIn(profile.timezone)) return { ok: false, fieldErrors: { date: ["That date is in the future."] } };

    const { error } = await supabase
      .from("body_weights")
      .upsert({ measured_on: date, weight_kg: weightKg, updated_at: new Date().toISOString() }, { onConflict: "user_id,measured_on" });
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't save. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved" };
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
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't delete. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
