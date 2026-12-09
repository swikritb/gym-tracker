import { cn } from "@/components/ui/cn";
import { formatKg } from "@/lib/format";

/** "−0.5 kg" / "+1.2 kg" / "±0 kg" / "—" */
export function WeightChange({ value, empty = "—", className }: { value: number | null; empty?: string; className?: string }) {
  if (value === null) return <span className={cn("text-muted", className)}>{empty}</span>;
  // Round first so a 0.04 kg change reads "±0 kg", not "+0 kg".
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "±";
  return (
    <span className={cn("tabular-nums", className)}>
      {sign}
      {formatKg(Math.abs(rounded))} kg
    </span>
  );
}
