"use client";

import { TrashIcon } from "@/components/icons";
import { IconButton } from "@/components/ui/button";
import type { BodyWeightEntry } from "@/lib/body-weight";
import { formatLong } from "@/lib/dates";
import { formatKg } from "@/lib/format";
import { dispatch } from "@/features/local/store";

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
  return (
    <li className="flex flex-wrap items-center gap-x-3 border-b border-line py-1">
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent<EditWeightDetail>(EDIT_WEIGHT_EVENT, { detail: { date: entry.date, weightKg: entry.weightKg } }))}
        aria-label={`Edit the entry for ${formatLong(entry.date)}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left transition-colors hover:text-accent active:text-accent"
      >
        <span className="min-w-0 flex-1 text-sm">{formatLong(entry.date)}</span>
        <span className="font-semibold tabular-nums">{formatKg(entry.weightKg)} kg</span>
      </button>
      {/* Gone at once (and on the server when there's signal). */}
      <IconButton aria-label={`Delete the entry for ${formatLong(entry.date)}`} onClick={() => dispatch({ t: "bodyWeightDelete", date: entry.date })}>
        <TrashIcon size={18} />
      </IconButton>
    </li>
  );
}
