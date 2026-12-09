"use client";

import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, XIcon } from "@/components/icons";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { FormMessage, inputClass } from "@/components/ui/field";
import { Photo } from "@/components/ui/photo";
import { Sheet } from "@/components/ui/sheet";
import { Toast, useToast } from "@/components/ui/toast";
import { initialFormState } from "@/lib/action-state";
import { callAction, guardForm, OFFLINE_MESSAGE } from "@/lib/network";
import { WEEKDAY_LONG, WEEKDAY_SHORT } from "@/lib/dates";
import { formatTarget } from "@/lib/format";
import type { RoutineDayWithItems } from "@/services/routine";
import type { Exercise, Weekday } from "@/types/domain";
import { addExistingToDay, moveItem, removeFromDay, restoreToDay, saveDayTitle } from "./actions";
import { ExerciseForm } from "./exercise-form";

// A lost connection shows a message instead of the error page.
const guardedSaveDayTitle = guardForm(saveDayTitle);
const guardedAddExistingToDay = guardForm(addExistingToDay);

type SheetState = { mode: "new" } | { mode: "edit"; exercise: Exercise } | { mode: "library" } | null;

type Props = {
  routine: RoutineDayWithItems[];
  library: Exercise[];
  imageUrls: Record<string, string>;
  todayWeekday: Weekday;
};

export function RoutineEditor({ routine, library, imageUrls, todayWeekday }: Props) {
  const [selected, setSelected] = useState<Weekday>(todayWeekday);
  const [sheet, setSheet] = useState<SheetState>(null);
  // Phones: rows show just the name and ✕; "Reorder" swaps ✕ for ↑ ↓ so names get the room.
  const [reorder, setReorder] = useState(false);
  const closeSheet = useCallback(() => setSheet(null), []);
  const { toast, show, dismiss } = useToast();

  // Removing is instant (easy to mis-tap on a phone), so offer an Undo.
  function removed(weekday: Weekday, exercise: Exercise, index: number) {
    show({
      title: "Removed",
      text: `${exercise.name} · ${WEEKDAY_SHORT[weekday]}`,
      tone: "done",
      action: {
        label: "Undo",
        onClick: async () => {
          const res = await callAction(() => restoreToDay({ weekday, exerciseId: exercise.id, index }), { ok: false, message: OFFLINE_MESSAGE }).catch(() => ({
            ok: false,
            message: "Try again.",
          }));
          if (!res.ok) show({ title: "Couldn't undo", text: res.message ?? "Try again.", tone: "error" });
        },
      },
    });
  }
  const day = routine[selected]!;
  const isRest = day.items.length === 0;
  // Only meaningful with 2+ exercises; never strands a day without its ✕ buttons.
  const reordering = reorder && day.items.length > 1;
  const onDay = day.items.map((i) => i.exercise.id);

  return (
    <>
      {/* Day picker — 7 equal columns, fits a 320px phone */}
      <div role="tablist" aria-label="Day of the week" className="mb-4 grid grid-cols-7 gap-1.5">
        {routine.map((d) => {
          const active = d.weekday === selected;
          const rest = d.items.length === 0;
          return (
            <button
              key={d.weekday}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls="day-panel"
              onClick={() => {
                setSelected(d.weekday);
                setReorder(false);
              }}
              className={cn(
                "relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-[3px] border px-0.5 transition-colors",
                active ? "border-accent bg-accent/10" : "border-line bg-surface-solid/50 hover:border-line-strong",
                rest && !active && "hatch-soft",
              )}
            >
              <span className={cn("label", active && "text-accent!")}>{WEEKDAY_SHORT[d.weekday]}</span>
              <span className={cn("max-w-full truncate text-[11px] sm:text-xs", rest ? "text-muted" : "font-semibold")}>
                {rest ? "Rest" : d.title || `${d.items.length} ex`}
              </span>
              {d.weekday === todayWeekday && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" aria-label="Today" />}
            </button>
          );
        })}
      </div>

      <Card id="day-panel" role="tabpanel" aria-label={WEEKDAY_LONG[selected]}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="label">{WEEKDAY_LONG[selected]}</p>
            <p className="mt-1 text-sm text-muted">
              {isRest ? "Rest day — add an exercise to make it a workout day." : `${day.items.length} ${day.items.length === 1 ? "exercise" : "exercises"}`}
            </p>
          </div>
          {day.items.length > 1 && (
            <button
              type="button"
              onClick={() => setReorder((r) => !r)}
              aria-pressed={reordering}
              className={cn(
                "inline-flex min-h-11 items-center rounded-[3px] border px-3.5 text-[13px] font-semibold transition-[color,background-color,transform] active:scale-95 sm:hidden",
                reordering ? "border-accent bg-accent text-on-accent" : "border-line-strong text-muted",
              )}
            >
              {reordering ? "Done" : "Reorder"}
            </button>
          )}
        </div>

        {!isRest && <DayTitleForm key={selected} weekday={selected} title={day.title} />}

        {isRest ? (
          <div className="hatch-soft my-2 rounded-[3px] border border-dashed border-line-strong px-5 py-8 text-center">
            <p className="font-semibold">Rest day</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Scheduled rest never breaks your streak.</p>
          </div>
        ) : (
          <ol className="mt-2 border-t border-line">
            {day.items.map((item, index) => (
              <RoutineRow
                key={item.itemId}
                itemId={item.itemId}
                exercise={item.exercise}
                imageUrl={item.exercise.imagePath ? imageUrls[item.exercise.imagePath] : undefined}
                isFirst={index === 0}
                isLast={index === day.items.length - 1}
                reorder={reordering}
                onEdit={() => setSheet({ mode: "edit", exercise: item.exercise })}
                onRemoved={() => removed(selected, item.exercise, index)}
              />
            ))}
          </ol>
        )}

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:flex">
          <Button onClick={() => setSheet({ mode: "new" })}>
            <PlusIcon size={16} /> New exercise
          </Button>
          {library.length > 0 && (
            <Button variant="ghost" onClick={() => setSheet({ mode: "library" })}>
              Add from my exercises
            </Button>
          )}
        </div>
      </Card>

      <Sheet
        open={sheet !== null}
        onClose={closeSheet}
        title={
          sheet?.mode === "edit"
            ? "Edit exercise"
            : sheet?.mode === "library"
              ? `Add to ${WEEKDAY_LONG[selected]}`
              : `New exercise · ${WEEKDAY_SHORT[selected]}`
        }
      >
        {sheet?.mode === "library" ? (
          <LibraryPicker key={`lib-${selected}`} weekday={selected} library={library} onDay={onDay} onDone={closeSheet} />
        ) : sheet ? (
          <ExerciseForm
            key={sheet.mode === "edit" ? sheet.exercise.id : `new-${selected}`}
            weekday={selected}
            exercise={sheet.mode === "edit" ? sheet.exercise : undefined}
            imageUrl={sheet.mode === "edit" && sheet.exercise.imagePath ? imageUrls[sheet.exercise.imagePath] : null}
            library={library}
            onDay={onDay}
            onDone={closeSheet}
          />
        ) : null}
      </Sheet>
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

function RoutineRow({
  itemId,
  exercise,
  imageUrl,
  isFirst,
  isLast,
  reorder,
  onEdit,
  onRemoved,
}: {
  itemId: string;
  exercise: Exercise;
  imageUrl?: string;
  isFirst: boolean;
  isLast: boolean;
  reorder: boolean;
  onEdit: () => void;
  onRemoved: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const res = await callAction(fn, { ok: false, message: OFFLINE_MESSAGE });
      setError(res.ok ? undefined : res.message);
    });

  return (
    <li className={cn("border-b border-line py-3 transition-opacity", pending && "opacity-50")}>
      <div className="flex items-center gap-3">
        {imageUrl ? <Photo src={imageUrl} size={48} /> : null}
        <button type="button" onClick={onEdit} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="block font-semibold wrap-anywhere">{exercise.name}</span>
          <span className="block truncate text-[13px] text-muted">
            {formatTarget(exercise.targetSets, exercise.repMin, exercise.repMax)}
            {exercise.notes ? ` · ${exercise.notes}` : ""}
          </span>
        </button>
        <div className="flex shrink-0 items-center">
          <IconButton
            aria-label={`Move ${exercise.name} up`}
            disabled={isFirst || pending}
            onClick={() => run(() => moveItem(itemId, "up"))}
            className={cn(!reorder && "max-sm:hidden")}
          >
            <ArrowUpIcon size={18} />
          </IconButton>
          <IconButton
            aria-label={`Move ${exercise.name} down`}
            disabled={isLast || pending}
            onClick={() => run(() => moveItem(itemId, "down"))}
            className={cn(!reorder && "max-sm:hidden")}
          >
            <ArrowDownIcon size={18} />
          </IconButton>
          {/* Tapping the name edits too; phones skip this button to give the name room. */}
          <IconButton aria-label={`Edit ${exercise.name}`} onClick={onEdit} className="max-sm:hidden">
            <PencilIcon size={18} />
          </IconButton>
          <IconButton
            aria-label={`Remove ${exercise.name} from this day`}
            disabled={pending}
            className={cn(reorder && "max-sm:hidden")}
            onClick={() =>
              run(async () => {
                const res = await removeFromDay(itemId);
                if (res.ok) onRemoved();
                return res;
              })
            }
          >
            <XIcon size={18} />
          </IconButton>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </li>
  );
}

function DayTitleForm({ weekday, title }: { weekday: Weekday; title: string | null }) {
  const [state, action, pending] = useActionState(guardedSaveDayTitle, initialFormState);
  const [value, setValue] = useState(title ?? "");
  // `title` is refreshed from the server after a successful save.
  const dirty = value.trim() !== (title ?? "");

  return (
    <form action={action} className="mb-3 flex flex-wrap gap-2">
      <input type="hidden" name="weekday" value={weekday} />
      <label htmlFor="day-title" className="sr-only">
        Day name
      </label>
      <input
        id="day-title"
        name="title"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={40}
        placeholder="Name this day — e.g. Push, Legs"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        className={cn(inputClass, "min-w-0 flex-1")}
      />
      {dirty && (
        <Button type="submit" variant="ghost" disabled={pending} className="shrink-0">
          {pending ? "…" : "Save"}
        </Button>
      )}
      {!state.ok && state.message && (
        <div className="basis-full">
          <FormMessage ok={false} message={state.message} />
        </div>
      )}
    </form>
  );
}

function LibraryPicker({ weekday, library, onDay, onDone }: { weekday: Weekday; library: Exercise[]; onDay: string[]; onDone: () => void }) {
  const [state, action, pending] = useActionState(guardedAddExistingToDay, initialFormState);
  // In the order ticked. Sent as hidden inputs, so ticks hidden by the search still count.
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const already = new Set(onDay);
  const q = query.trim().toLowerCase();
  // Ones already on the day go last: they can't be picked.
  const shown = (q ? library.filter((e) => e.name.toLowerCase().includes(q)) : library)
    .slice()
    .sort((a, b) => Number(already.has(a.id)) - Number(already.has(b.id)));
  const addable = library.filter((e) => !already.has(e.id)).length;
  const toggle = (id: string) => setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  if (addable === 0) {
    return <p className="pb-2 text-sm text-muted">Every exercise you have is already on {WEEKDAY_LONG[weekday]}.</p>;
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="weekday" value={weekday} />
      {picked.map((id) => (
        <input key={id} type="hidden" name="exerciseId" value={id} />
      ))}
      {library.length > 8 && (
        // Stays just under the sheet's title while the list scrolls.
        <div className="sticky top-(--sheet-head) z-10 -mx-5 -mt-4 bg-surface-solid px-5 pt-4 pb-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your exercises"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-label="Search your exercises"
            className={inputClass}
          />
        </div>
      )}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="label mb-2">Pick one or more</legend>
        {shown.map((e) => {
          const isOn = already.has(e.id);
          return (
            <label
              key={e.id}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-[3px] border border-line px-3.5",
                isOn ? "opacity-55" : "cursor-pointer has-checked:border-accent has-checked:bg-accent/8",
              )}
            >
              <input
                type="checkbox"
                checked={isOn || picked.includes(e.id)}
                disabled={isOn}
                onChange={() => toggle(e.id)}
                className="size-4 accent-[var(--color-accent)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold wrap-anywhere">{e.name}</span>
                <span className="text-[13px] text-muted">{formatTarget(e.targetSets, e.repMin, e.repMax)}</span>
              </span>
              {isOn && <span className="label">Already added</span>}
            </label>
          );
        })}
        {shown.length === 0 && <p className="py-3 text-center text-sm text-muted">No exercises match “{query}”.</p>}
      </fieldset>
      <FormMessage ok={state.ok} message={state.ok ? undefined : state.message} />
      {/* Solid footer pinned to the bottom of the sheet, so the list never shows through the (dimmed) button. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] border-t border-line bg-surface-solid px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <Button type="submit" disabled={pending || picked.length === 0} className="w-full">
          {pending ? "Adding…" : picked.length === 0 ? "Pick exercises to add" : `Add ${picked.length} ${picked.length === 1 ? "exercise" : "exercises"}`}
        </Button>
      </div>
    </form>
  );
}
