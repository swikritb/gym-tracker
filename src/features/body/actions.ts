"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { toUserMessage } from "@/lib/errors";
import { fromZodError, type FormState } from "@/lib/action-state";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import { bodyWeightSchema, deleteBodyWeightSchema } from "@/schemas/body-weight";
import { getProfile } from "@/services/profile";

/** Logs (or replaces) the body weight for a day. */
export async function logBodyWeight(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = bodyWeightSchema.safeParse({
    date: formData.get("date") ?? undefined,
    weightKg:
      String(formData.get("weightKg") ?? "")
        .trim()
        .replace(",", ".") || undefined,
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const { weightKg } = parsed.data;

  try {
    const [{ supabase }, profile] = await Promise.all([requireUser(), getProfile()]);
    // Work out "today" here, not in the browser: an app left open past
    // midnight would otherwise log against yesterday.
    const today = todayIn(profile.timezone);
    const date = parsed.data.date ?? today;
    if (date > today) return { ok: false, fieldErrors: { date: ["That date is in the future."] } };

    const { error } = await supabase
      .from("body_weights")
      .upsert({ measured_on: date, weight_kg: weightKg, updated_at: new Date().toISOString() }, { onConflict: "user_id,measured_on" });
    if (error) throw new Error(error.message);
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, message: toUserMessage(e, "Couldn't save. Try again.") };
  }
  revalidateBody();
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
    return { ok: false, message: toUserMessage(e, "Couldn't delete. Try again.") };
  }
  revalidateBody();
  return { ok: true };
}

/** Body weight shows on Home and the Body page only. */
function revalidateBody() {
  revalidatePath("/");
  revalidatePath("/body");
}
