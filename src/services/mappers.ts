import type { Tables } from "@/types/database";
import type { Exercise } from "@/types/domain";

export function toExercise(row: Tables<"exercises">): Exercise {
  return {
    id: row.id,
    name: row.name,
    targetSets: row.target_sets,
    repMin: row.rep_min,
    repMax: row.rep_max,
    notes: row.notes,
    imagePath: row.image_path,
  };
}
