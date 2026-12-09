import { z } from "zod";
import { isValidDate } from "@/lib/dates";

const dateString = z.string().refine(isValidDate, "Invalid date");

export const weightKg = z.number().finite().min(0, "Weight can't be negative").max(1000, "That's a lot of weight");

export const saveSetsSchema = z.object({
  date: dateString,
  exerciseId: z.uuid(),
  sets: z
    .array(
      z.object({
        weightKg,
        reps: z.number().int().min(1, "Reps must be at least 1").max(100, "Max 100 reps").nullable(),
        done: z.boolean(),
      }),
    )
    .min(1, "Keep at least one set")
    .max(20, "Max 20 sets"),
  /** Refresh streak/PR pages (a set was ticked or unticked). */
  refresh: z.boolean(),
});
export type SaveSetsInput = z.infer<typeof saveSetsSchema>;

export const finishWorkoutSchema = z.object({
  date: dateString,
  title: z.string().max(40).nullable(),
  /** When Finish was tapped (it may be sent much later, after being offline). */
  at: z.iso.datetime({ offset: true }).optional(),
});
