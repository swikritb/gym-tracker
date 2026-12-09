"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { toUserMessage, UserError } from "@/lib/errors";
import { requireUser, type ServerClient } from "@/lib/supabase/server";
import { fromZodError, type FormState } from "@/lib/action-state";
import { dayTitleSchema, exerciseFormSchema, IMAGE_TYPES, MAX_IMAGE_BYTES, weekdaySchema } from "@/schemas/routine";
import { z } from "zod";
import { sameExerciseName } from "@/lib/exercise-name";

const BUCKET = "exercise-images";
const EXT: Record<(typeof IMAGE_TYPES)[number], string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function done(message?: string): FormState {
  revalidatePath("/", "layout");
  return { ok: true, message };
}

function fail(e: unknown): FormState {
  unstable_rethrow(e); // an expired session redirects to /login
  return { ok: false, message: toUserMessage(e) };
}

async function uploadImage(supabase: ServerClient, userId: string, file: File): Promise<string> {
  const type = file.type as (typeof IMAGE_TYPES)[number];
  if (!IMAGE_TYPES.includes(type)) throw new UserError("Photo must be a JPG, PNG or WebP.");
  if (file.size > MAX_IMAGE_BYTES) throw new UserError("Photo must be under 3 MB.");
  const path = `${userId}/${crypto.randomUUID()}.${EXT[type]}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: type, upsert: false });
  if (error) {
    console.error(error);
    throw new UserError("Photo upload failed. Try again, or save without a photo.");
  }
  return path;
}

async function nextPosition(supabase: ServerClient, weekday: number): Promise<number> {
  const { data, error } = await supabase.from("routine_items").select("position").eq("weekday", weekday).order("position", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return (data[0]?.position ?? -1) + 1;
}

/** Create an exercise (and add it to a day) or update an existing one. */
export async function saveExercise(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = exerciseFormSchema.safeParse({
    id: formData.get("id") || undefined,
    weekday: formData.get("weekday") ?? undefined,
    name: formData.get("name"),
    targetSets: formData.get("targetSets"),
    repMin: formData.get("repMin"),
    repMax: formData.get("repMax"),
    notes: formData.get("notes"),
    removeImage: formData.get("removeImage"),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;
  const image = formData.get("image");
  const hasImage = image instanceof File && image.size > 0;

  try {
    const { supabase, userId } = await requireUser();

    // One exercise per name, so a lift's history and PRs never split in two.
    const { data: names, error: namesErr } = await supabase.from("exercises").select("id, name");
    if (namesErr) throw new Error(namesErr.message);
    // Editing without renaming is always allowed, even if an older duplicate exists.
    const current = v.id ? names.find((e) => e.id === v.id) : undefined;
    const renamed = !current || !sameExerciseName(current.name, v.name);
    const clash = renamed ? names.find((e) => e.id !== v.id && sameExerciseName(e.name, v.name)) : undefined;
    if (clash) return { ok: false, fieldErrors: { name: [`You already have “${clash.name}”. Add that one instead.`] } };

    const fields = {
      name: v.name,
      target_sets: v.targetSets,
      rep_min: v.repMin,
      rep_max: v.repMax,
      notes: v.notes,
    };

    if (v.id) {
      const { data: existing, error: getErr } = await supabase.from("exercises").select("image_path").eq("id", v.id).maybeSingle();
      if (getErr) throw new Error(getErr.message);
      if (!existing) return { ok: false, message: "That exercise no longer exists." };

      let imagePath = existing.image_path;
      if (hasImage) imagePath = await uploadImage(supabase, userId, image);
      else if (v.removeImage) imagePath = null;

      const { error } = await supabase
        .from("exercises")
        .update({ ...fields, image_path: imagePath })
        .eq("id", v.id);
      if (error) throw new Error(error.message);
      if (existing.image_path && existing.image_path !== imagePath) {
        await supabase.storage.from(BUCKET).remove([existing.image_path]);
      }
      return done("Exercise updated");
    }

    if (v.weekday === undefined) return { ok: false, message: "Pick a day for this exercise." };
    const imagePath = hasImage ? await uploadImage(supabase, userId, image) : null;
    const { data: created, error } = await supabase
      .from("exercises")
      .insert({ ...fields, image_path: imagePath })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    const { error: itemErr } = await supabase
      .from("routine_items")
      .insert({ weekday: v.weekday, exercise_id: created.id, position: await nextPosition(supabase, v.weekday) });
    if (itemErr) throw new Error(itemErr.message);
    return done("Exercise added");
  } catch (e) {
    return fail(e);
  }
}

const addItemsSchema = z.object({
  weekday: weekdaySchema,
  items: z
    .array(z.object({ itemId: z.uuid(), exerciseId: z.uuid() }))
    .min(1)
    .max(50),
});

/**
 * Adds exercises from the library to a day, in order, with ids made on the
 * phone (so a change queued offline can refer to them, and a resend is
 * harmless). Ones already on the day are skipped.
 */
export async function addItems(input: { weekday: number; items: { itemId: string; exerciseId: string }[] }): Promise<FormState & { stale?: boolean }> {
  const parsed = addItemsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Pick an exercise." };
  try {
    const { supabase } = await requireUser();
    const { weekday, items } = parsed.data;
    let position = await nextPosition(supabase, weekday);
    let duplicate = false;
    for (const item of items) {
      const { error } = await supabase.from("routine_items").insert({ id: item.itemId, weekday, exercise_id: item.exerciseId, position: position++ });
      if (!error) continue;
      if (error.code === "23503") throw new UserError("That exercise was deleted.");
      if (error.code !== "23505") throw new Error(error.message);
      // 23505: this item was sent before (fine), or the exercise was already on the day (added on another device).
      if (!(await itemExists(supabase, item.itemId))) duplicate = true;
    }
    // Already on the day (added on another device): the rest are saved; the phone
    // has an item id the server doesn't, so it fetches the server's day.
    return duplicate ? { ok: true, stale: true } : { ok: true };
  } catch (e) {
    return fail(e);
  }
}

async function itemExists(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], id: string) {
  const { data } = await supabase.from("routine_items").select("id").eq("id", id).maybeSingle();
  return data !== null;
}

export async function removeFromDay(itemId: string): Promise<FormState> {
  if (!z.uuid().safeParse(itemId).success) return { ok: false, message: "Invalid item" };
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("routine_items").delete().eq("id", itemId);
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Undo for removeFromDay: puts the exercise back on the day at the same place. */
export async function restoreToDay(input: { weekday: number; exerciseId: string; index: number; itemId: string }): Promise<FormState> {
  const parsed = z.object({ weekday: weekdaySchema, exerciseId: z.uuid(), index: z.number().int().min(0).max(100), itemId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Couldn't undo." };
  const { weekday, exerciseId, index, itemId } = parsed.data;
  try {
    const { supabase } = await requireUser();
    const { data: added, error } = await supabase
      .from("routine_items")
      .insert({ id: itemId, weekday, exercise_id: exerciseId, position: 10_000 })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") {
        // Already back (sent before) — or the exercise was put back on the day another way.
        return (await itemExists(supabase, itemId)) ? { ok: true } : { ok: false, message: "That exercise is already on this day." };
      }
      if (error.code === "23503") throw new UserError("That exercise was deleted, so it can't be put back.");
      throw new Error(error.message);
    }
    const { data: items, error: listErr } = await supabase
      .from("routine_items")
      .select("id")
      .eq("weekday", weekday)
      .neq("id", added.id)
      .order("position")
      .order("created_at");
    if (listErr) throw new Error(listErr.message);
    const ids = items.map((i) => i.id);
    ids.splice(Math.min(index, ids.length), 0, added.id);
    const results = await Promise.all(ids.map((id, position) => supabase.from("routine_items").update({ position }).eq("id", id)));
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Saves a day's exercise order (after a drag): `ids` top to bottom. Items the
 * phone didn't know about (added on another device) keep their place after
 * these; unknown ids (removed elsewhere) are ignored.
 */
export async function reorderDay(input: { weekday: number; ids: string[] }): Promise<FormState> {
  const parsed = z.object({ weekday: weekdaySchema, ids: z.array(z.uuid()).max(100) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid order" };
  const { weekday, ids } = parsed.data;
  try {
    const { supabase } = await requireUser();
    const { data: items, error } = await supabase.from("routine_items").select("id").eq("weekday", weekday).order("position").order("created_at");
    if (error) throw new Error(error.message);
    const onServer = new Set(items.map((i) => i.id));
    const wanted = ids.filter((id) => onServer.has(id));
    const order = [...new Set([...wanted, ...items.map((i) => i.id)])];
    const results = await Promise.all(order.map((id, position) => supabase.from("routine_items").update({ position }).eq("id", id)));
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Deletes an exercise everywhere, including its history. */
export async function deleteExercise(exerciseId: string): Promise<FormState> {
  if (!z.uuid().safeParse(exerciseId).success) return { ok: false, message: "Invalid exercise" };
  try {
    const { supabase } = await requireUser();
    const { data, error } = await supabase.from("exercises").delete().eq("id", exerciseId).select("image_path");
    if (error) throw new Error(error.message);
    const path = data[0]?.image_path;
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    return done("Exercise deleted");
  } catch (e) {
    return fail(e);
  }
}

export async function setDayTitle(input: { weekday: number; title: string | null }): Promise<FormState> {
  const parsed = dayTitleSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("routine_days").upsert({ weekday: parsed.data.weekday, title: parsed.data.title }, { onConflict: "user_id,weekday" });
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
