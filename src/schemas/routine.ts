import { z } from "zod";

export const weekdaySchema = z.coerce.number().int().min(0).max(6);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const exerciseFormSchema = z
  .object({
    id: z.uuid().optional(),
    weekday: weekdaySchema.optional(),
    name: z.string().trim().min(1, "Give it a name").max(80, "Keep it under 80 characters"),
    targetSets: z.coerce.number().int().min(1, "At least 1 set").max(20, "Max 20 sets"),
    repMin: z.coerce.number().int().min(1, "At least 1 rep").max(100),
    repMax: z.coerce.number().int().min(1, "At least 1 rep").max(100),
    notes: optionalText(500),
    removeImage: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  })
  .refine((v) => v.repMax >= v.repMin, { message: "Max reps must be ≥ min reps", path: ["repMax"] });

export type ExerciseFormValues = z.infer<typeof exerciseFormSchema>;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/**
 * Photos are shrunk in the browser before upload (see lib/resize-image.ts), so this
 * is only a backstop. It stays well under Vercel's 4.5 MB request limit and the
 * Server Action body limit in next.config.ts.
 */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export const dayTitleSchema = z.object({
  weekday: weekdaySchema,
  title: optionalText(40),
});
