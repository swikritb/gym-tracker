import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/supabase/server";
import type { BodyWeightEntry } from "@/lib/body-weight";

/** The signed-in user's body-weight entries, oldest first (last ~3 years). */
export const getBodyWeights = cache(async (): Promise<BodyWeightEntry[]> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("body_weights")
    .select("measured_on, weight_kg")
    .order("measured_on", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`Could not load body weight: ${error.message}`);
  return data.map((r) => ({ date: r.measured_on, weightKg: Number(r.weight_kg) })).reverse();
});
