import type { Weekday } from "@/types/domain";

export type StarterExercise = { name: string; targetSets: number; repMin: number; repMax: number };
export type StarterDay = { weekday: Weekday; title: string | null; exercises: StarterExercise[] };

const ex = (name: string, targetSets: number, repMin: number, repMax: number): StarterExercise => ({ name, targetSets, repMin, repMax });

/** Common lifts, with sensible default targets. Also the pick-list for "I'll choose myself". */
export const CATALOG = {
  squat: ex("Squat", 3, 5, 8),
  bench: ex("Bench Press", 3, 6, 10),
  deadlift: ex("Deadlift", 3, 3, 5),
  ohp: ex("Overhead Press", 3, 6, 10),
  row: ex("Barbell Row", 3, 8, 10),
  pullup: ex("Pull-up", 3, 6, 10),
  pulldown: ex("Lat Pulldown", 3, 8, 12),
  rdl: ex("Romanian Deadlift", 3, 8, 10),
  legPress: ex("Leg Press", 3, 10, 12),
  legCurl: ex("Leg Curl", 3, 10, 12),
  calf: ex("Calf Raise", 3, 12, 15),
  inclineDb: ex("Incline Dumbbell Press", 3, 8, 12),
  lateral: ex("Lateral Raise", 3, 12, 15),
  facePull: ex("Face Pull", 3, 12, 15),
  pushdown: ex("Tricep Pushdown", 3, 10, 12),
  curl: ex("Dumbbell Curl", 3, 10, 12),
} as const;

const C = CATALOG;

export type PlanId = "full-body" | "upper-lower" | "ppl" | "custom";

type Session = { title: string; exercises: StarterExercise[] };

/** Each plan's sessions, rotated across the chosen training days in order. */
const SESSIONS: Record<Exclude<PlanId, "custom">, Session[]> = {
  "full-body": [
    { title: "Full body A", exercises: [C.squat, C.bench, C.row, C.ohp, C.curl] },
    { title: "Full body B", exercises: [C.deadlift, C.ohp, C.pulldown, C.legPress, C.pushdown] },
  ],
  "upper-lower": [
    { title: "Upper", exercises: [C.bench, C.row, C.ohp, C.pulldown, C.pushdown, C.curl] },
    { title: "Lower", exercises: [C.squat, C.rdl, C.legPress, C.legCurl, C.calf] },
  ],
  ppl: [
    { title: "Push", exercises: [C.bench, C.ohp, C.inclineDb, C.lateral, C.pushdown] },
    { title: "Pull", exercises: [C.deadlift, C.pullup, C.row, C.facePull, C.curl] },
    { title: "Legs", exercises: [C.squat, C.rdl, C.legPress, C.legCurl, C.calf] },
  ],
};

export const PLANS: { id: PlanId; name: string; blurb: string; bestFor: (days: number) => boolean }[] = [
  { id: "full-body", name: "Full body", blurb: "Whole body each session, alternating A / B.", bestFor: (n) => n <= 3 },
  { id: "upper-lower", name: "Upper / Lower", blurb: "Alternate upper-body and leg days.", bestFor: (n) => n === 4 },
  { id: "ppl", name: "Push / Pull / Legs", blurb: "Chest & shoulders, back & arms, then legs.", bestFor: (n) => n === 3 || n >= 5 },
  { id: "custom", name: "I’ll pick exercises myself", blurb: "Choose from common lifts or add your own.", bestFor: () => false },
];

/** Lay a plan's sessions over the chosen weekdays (in week order), cycling as needed. */
export function buildPlan(plan: Exclude<PlanId, "custom">, days: readonly Weekday[]): StarterDay[] {
  const sessions = SESSIONS[plan];
  return [...days]
    .sort((a, b) => a - b)
    .map((weekday, i) => {
      const s = sessions[i % sessions.length]!;
      return { weekday, title: s.title, exercises: [...s.exercises] };
    });
}
