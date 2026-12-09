import type { Metadata } from "next";
import { DayView } from "@/features/day/day-view";

export const metadata: Metadata = { title: "Edit day" };

export default function DayPage() {
  return <DayView />;
}
