export type StarterExercise = { name: string; targetSets: number; repMin: number; repMax: number };

const ex = (name: string, targetSets: number, repMin: number, repMax: number): StarterExercise => ({ name, targetSets, repMin, repMax });

/** Common lifts with sensible default targets, offered when setting up the first workout. */
export const COMMON_LIFTS: StarterExercise[] = [
  ex("Squat", 3, 5, 8),
  ex("Bench Press", 3, 6, 10),
  ex("Deadlift", 3, 3, 5),
  ex("Overhead Press", 3, 6, 10),
  ex("Barbell Row", 3, 8, 10),
  ex("Pull-up", 3, 6, 10),
  ex("Lat Pulldown", 3, 8, 12),
  ex("Romanian Deadlift", 3, 8, 10),
  ex("Leg Press", 3, 10, 12),
  ex("Leg Curl", 3, 10, 12),
  ex("Calf Raise", 3, 12, 15),
  ex("Incline Dumbbell Press", 3, 8, 12),
  ex("Lateral Raise", 3, 12, 15),
  ex("Face Pull", 3, 12, 15),
  ex("Tricep Pushdown", 3, 10, 12),
  ex("Dumbbell Curl", 3, 10, 12),
];

/** New exercises typed in by the user start here. */
export const DEFAULT_TARGET = { targetSets: 3, repMin: 8, repMax: 12 };
