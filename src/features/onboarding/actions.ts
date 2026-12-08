"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { sameExerciseName } from "@/lib/exercise-name";
import { requireUser } from "@/lib/supabase/server";
import { weekdaySchema } from "@/schemas/routine";

const exerciseSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    targetSets: z.number().int().min(1).max(20),
    repMin: z.number().int().min(1).max(100),
    repMax: z.number().int().min(1).max(100),
  })
  .refine((e) => e.repMax >= e.repMin);

const planSchema = z
  .array(
    z.object({
      weekday: weekdaySchema,
      title: z.string().trim().max(40).nullable(),
      exercises: z.array(exerciseSchema).min(1, "Add at least one exercise to each training day.").max(30, "A day can have up to 30 exercises."),
    }),
  )
  .min(1, "Pick at least one training day.")
  .max(7);

export type StarterPlanInput = z.input<typeof planSchema>;

/**
 * Saves the setup wizard's week: creates the exercises (reusing any the user
 * already has with the same name), names each day and adds the exercises in order.
 * Only for an empty week, so running it twice can't double everything up.
 */
export async function createStarterRoutine(input: StarterPlanInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your plan and try again." };
  const days = parsed.data;
  if (new Set(days.map((d) => d.weekday)).size !== days.length) return { ok: false, error: "Each day can only appear once." };

  try {
    const { supabase } = await requireUser();
    const [items, library] = await Promise.all([
      supabase.from("routine_items").select("id", { head: true, count: "exact" }),
      supabase.from("exercises").select("id, name"),
    ]);
    if (items.error) throw new Error(items.error.message);
    if (library.error) throw new Error(library.error.message);
    if ((items.count ?? 0) > 0) return { ok: false, error: "Your week is already set up — edit it on the Routine page." };

    // One exercise per name: reuse existing ones, create the rest once.
    const ids = new Map<string, string>();
    const findId = (name: string) => [...ids.entries()].find(([n]) => sameExerciseName(n, name))?.[1];
    for (const e of library.data) ids.set(e.name, e.id);
    const toCreate: z.infer<typeof exerciseSchema>[] = [];
    for (const e of days.flatMap((d) => d.exercises)) {
      if (!findId(e.name) && !toCreate.some((c) => sameExerciseName(c.name, e.name))) toCreate.push(e);
    }
    const created: string[] = [];
    if (toCreate.length) {
      const { data, error } = await supabase
        .from("exercises")
        .insert(toCreate.map((e) => ({ name: e.name, target_sets: e.targetSets, rep_min: e.repMin, rep_max: e.repMax })))
        .select("id, name");
      if (error) throw new Error(error.message);
      for (const e of data) {
        ids.set(e.name, e.id);
        created.push(e.id);
      }
    }

    // Every chosen day gets this plan's title, or none (clears an old one).
    const titles = await supabase.from("routine_days").upsert(
      days.map((d) => ({ weekday: d.weekday, title: d.title })),
      { onConflict: "user_id,weekday" },
    );
    if (titles.error) throw new Error(titles.error.message);

    const rows = days.flatMap((d) => {
      const seen = new Set<string>();
      return d.exercises.flatMap((e) => {
        const id = findId(e.name);
        if (!id || seen.has(id)) return [];
        seen.add(id);
        return [{ weekday: d.weekday, exercise_id: id, position: seen.size - 1 }];
      });
    });
    const { error } = await supabase.from("routine_items").insert(rows);
    if (error) {
      // Don't leave the exercises behind (e.g. the same plan saved twice at once).
      if (created.length) await supabase.from("exercises").delete().in("id", created);
      if (error.code === "23505") return { ok: false, error: "Your week is already set up — edit it on the Routine page." };
      throw new Error(error.message);
    }
  } catch (e) {
    unstable_rethrow(e); // an expired session redirects to /login
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save your plan. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
