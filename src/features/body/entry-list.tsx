"use client";

import { useState, useTransition } from "react";
import { TrashIcon } from "@/components/icons";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { BodyWeightEntry } from "@/lib/body-weight";
import { formatLong } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import { deleteBodyWeight } from "./actions";
import { callAction, OFFLINE_MESSAGE } from "@/lib/network";

/** Newest-first list of entries. To edit one, log the same date again. */
export function EntryList({ entries }: { entries: BodyWeightEntry[] }) {
  return (
    <ul className="border-t border-line">
      {entries.map((e) => (
        <Row key={e.date} entry={e} />
      ))}
    </ul>
  );
}

function Row({ entry }: { entry: BodyWeightEntry }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <li className={cn("flex items-center gap-3 border-b border-line py-2.5 transition-opacity", pending && "opacity-50")}>
      <span className="flex-1 text-sm">{formatLong(entry.date)}</span>
      <span className="font-semibold tabular-nums">{formatKg(entry.weightKg)} kg</span>
      <IconButton
        aria-label={`Delete the entry for ${formatLong(entry.date)}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await callAction(() => deleteBodyWeight(entry.date), { ok: false, message: OFFLINE_MESSAGE });
            setError(res.ok ? undefined : res.message);
          })
        }
      >
        <TrashIcon size={18} />
      </IconButton>
      {error && <span className="text-[13px] text-danger">{error}</span>}
    </li>
  );
}
