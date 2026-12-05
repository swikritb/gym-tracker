import { z } from "zod";
import { isValidDate } from "@/lib/dates";

export const bodyWeightSchema = z.object({
  /** Omitted by the dashboard's "Log today" — the server fills in today. */
  date: z.string().refine(isValidDate, "Pick a valid date").optional(),
  weightKg: z.coerce
    .number({ error: "Enter your weight in kg" })
    .min(20, "Weight must be at least 20 kg")
    .max(400, "Weight must be under 400 kg"),
});

export const deleteBodyWeightSchema = z.object({ date: z.string().refine(isValidDate, "Invalid date") });
