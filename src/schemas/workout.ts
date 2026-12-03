import { z } from "zod";
import { isValidDate } from "@/lib/dates";

const dateString = z.string().refine(isValidDate, "Invalid date");

export const weightKg = z.number().finite().min(0, "Weight can't be negative").max(1000, "That's a lot of weight");

export const saveLogSchema = z.object({
  date: dateString,
  exerciseId: z.uuid(),
  weightKg,
  done: z.boolean(),
});
export type SaveLogInput = z.infer<typeof saveLogSchema>;

/** A weight typed while editing — deliberately has no `done`. */
export const weightDraftSchema = saveLogSchema.omit({ done: true });
export type WeightDraftInput = z.infer<typeof weightDraftSchema>;

export const finishWorkoutSchema = z.object({
  date: dateString,
  title: z.string().max(40).nullable(),
});
