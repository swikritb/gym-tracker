import { cn } from "@/components/ui/cn";
import { formatKg } from "@/lib/format";

/** "−0.5 kg" / "+1.2 kg" / "±0 kg" / "—" */
export function WeightChange({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return <span className={cn("text-muted", className)}>—</span>;
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  return (
    <span className={cn("tabular-nums", className)}>
      {sign}
      {formatKg(Math.abs(value))} kg
    </span>
  );
}
