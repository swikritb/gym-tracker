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

/** Fired when an entry is tapped; the body-weight form loads it for editing. */
export const EDIT_WEIGHT_EVENT = "repslift:edit-weight";
export type EditWeightDetail = { date: string; weightKg: number };

/** Newest-first list of entries. Tap one to edit it in the form above. */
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
    <li className={cn("flex flex-wrap items-center gap-x-3 border-b border-line py-1 transition-opacity", pending && "opacity-50")}>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent<EditWeightDetail>(EDIT_WEIGHT_EVENT, { detail: { date: entry.date, weightKg: entry.weightKg } }))}
        aria-label={`Edit the entry for ${formatLong(entry.date)}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left transition-colors hover:text-accent active:text-accent"
      >
        <span className="min-w-0 flex-1 text-sm">{formatLong(entry.date)}</span>
        <span className="font-semibold tabular-nums">{formatKg(entry.weightKg)} kg</span>
      </button>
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
      {error && <span className="basis-full pb-2 text-[13px] text-danger">{error}</span>}
    </li>
  );
}
