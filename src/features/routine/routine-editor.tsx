"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { GripIcon, PencilIcon, PlusIcon, XIcon } from "@/components/icons";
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
import { buzz } from "@/lib/haptics";
import type { RoutineDayWithItems } from "@/services/routine";
import type { Exercise, Weekday } from "@/types/domain";
import { addExistingToDay, removeFromDay, reorderDay, restoreToDay, saveDayTitle } from "./actions";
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
              onClick={() => setSelected(d.weekday)}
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
        </div>

        {!isRest && <DayTitleForm key={`title-${selected}`} weekday={selected} title={day.title} />}

        {isRest ? (
          <div className="hatch-soft my-2 rounded-[3px] border border-dashed border-line-strong px-5 py-8 text-center">
            <p className="font-semibold">Rest day</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Scheduled rest never breaks your streak.</p>
          </div>
        ) : (
          <DayList
            key={`list-${selected}`}
            weekday={selected}
            items={day.items}
            imageUrls={imageUrls}
            onEdit={(exercise) => setSheet({ mode: "edit", exercise })}
            onRemoved={(exercise, index) => removed(selected, exercise, index)}
          />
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

type Item = RoutineDayWithItems["items"][number];
/** h = the dragged row's height: how far the others slide to make room. */
type Drag = { index: number; over: number; dy: number; h: number };

/**
 * A day's exercises, reordered by dragging the grip (press, move, let go); the
 * other rows slide out of the way. Saved as a whole on release; keyboard users
 * move a focused grip with ↑ ↓.
 */
function DayList({
  weekday,
  items: initial,
  imageUrls,
  onEdit,
  onRemoved,
}: {
  weekday: Weekday;
  items: Item[];
  imageUrls: Record<string, string>;
  onEdit: (exercise: Exercise) => void;
  onRemoved: (exercise: Exercise, index: number) => void;
}) {
  const [items, setItems] = useState(initial);
  // New order from the server (after a save, add or remove): show it. Not a remount,
  // so a focused grip keeps focus between arrow-key moves.
  const [base, setBase] = useState(initial);
  if (initial !== base) {
    setBase(initial);
    setItems(initial);
  }
  const [drag, setDragState] = useState<Drag | null>(null);
  // Mirrored in a ref: a fast flick's move/release can arrive before React re-renders.
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const [saving, start] = useTransition();
  const [error, setError] = useState<string>();
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  // Measured at pick-up: where each row sits on the page.
  const geo = useRef<{ tops: number[]; heights: number[]; startY: number; startScroll: number; pointerY: number; moved: boolean } | null>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function save(next: Item[]) {
    setItems(next);
    setError(undefined);
    start(async () => {
      const res = await callAction(() => reorderDay({ weekday, ids: next.map((i) => i.itemId) }), { ok: false, message: OFFLINE_MESSAGE });
      if (!res.ok) {
        setItems(base); // back to the saved order
        setError(res.message ?? "Couldn't save the order.");
      }
    });
  }

  /** Recomputes the dragged row's offset and the slot it's over. */
  function follow(index: number) {
    const g = geo.current;
    if (!g) return;
    const dy = g.pointerY - g.startY + (window.scrollY - g.startScroll);
    const center = g.tops[index]! + g.heights[index]! / 2 + dy;
    let over = index;
    while (over < items.length - 1 && center > g.tops[over + 1]! + g.heights[over + 1]! / 2) over++;
    while (over > 0 && center < g.tops[over - 1]! + g.heights[over - 1]! / 2) over--;
    if (dragRef.current && dragRef.current.over !== over) buzz(6);
    setDrag({ index, over, dy, h: g.heights[index]! });
  }

  const onDown = (e: PointerEvent<HTMLButtonElement>, index: number) => {
    if (saving || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // keep getting moves when the finger leaves the grip
    } catch {
      return; // without capture the release could be missed and the drag would stick
    }
    const rects = rows.current.slice(0, items.length).map((r) => r!.getBoundingClientRect());
    geo.current = {
      tops: rects.map((r) => r.top + window.scrollY),
      heights: rects.map((r) => r.height),
      startY: e.clientY,
      startScroll: window.scrollY,
      pointerY: e.clientY,
      moved: false,
    };
    setDrag({ index, over: index, dy: 0, h: rects[index]!.height });
    buzz(12);
    // Near the top or bottom of the screen, scroll the page so long lists can be reordered.
    const tick = () => {
      const g = geo.current;
      if (!g) return;
      if (!g.moved) {
        // Edge scrolling only once the row is actually being dragged (not a press near the bottom).
        frame.current = requestAnimationFrame(tick);
        return;
      }
      const edge = 90;
      const speed =
        g.pointerY < edge ? -(edge - g.pointerY) / 6 : g.pointerY > window.innerHeight - edge - 70 ? (g.pointerY - (window.innerHeight - edge - 70)) / 6 : 0;
      if (speed) {
        window.scrollBy(0, speed);
        follow(index);
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>, index: number) => {
    if (!geo.current || dragRef.current?.index !== index) return;
    geo.current.pointerY = e.clientY;
    if (Math.abs(e.clientY - geo.current.startY) > 8) geo.current.moved = true;
    follow(index);
  };
  /** Let go: save the new place. Cancelled (call, system gesture): the row goes back, nothing saved. */
  const onUp = (commit: boolean) => {
    cancelAnimationFrame(frame.current);
    geo.current = null;
    const d = dragRef.current;
    if (!d) return;
    setDrag(null);
    if (!commit || d.over === d.index) return;
    const next = [...items];
    const [moved] = next.splice(d.index, 1);
    next.splice(d.over, 0, moved!);
    buzz(12);
    save(next);
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const to = e.key === "ArrowUp" ? index - 1 : e.key === "ArrowDown" ? index + 1 : -1;
    if (to < 0 || to >= items.length) return;
    e.preventDefault();
    if (saving) return; // one save at a time, so positions never mix
    const next = [...items];
    [next[index], next[to]] = [next[to]!, next[index]!];
    save(next);
    // Keep focus on the same exercise's grip.
    requestAnimationFrame(() => rows.current[to]?.querySelector<HTMLButtonElement>("[data-grip]")?.focus());
  };

  /** How far a row slides while another is dragged past it. */
  function shift(j: number) {
    if (!drag || j === drag.index) return 0;
    const h = drag.h;
    if (drag.index < drag.over && j > drag.index && j <= drag.over) return -h;
    if (drag.over < drag.index && j >= drag.over && j < drag.index) return h;
    return 0;
  }

  return (
    <>
      <ol className={cn("relative mt-2 border-t border-line", drag && "select-none")}>
        {items.map((item, index) => {
          const dragging = drag?.index === index;
          return (
            <RoutineRow
              key={item.itemId}
              ref={(el) => {
                rows.current[index] = el;
              }}
              itemId={item.itemId}
              exercise={item.exercise}
              imageUrl={item.exercise.imagePath ? imageUrls[item.exercise.imagePath] : undefined}
              canDrag={items.length > 1}
              dragging={dragging}
              style={{
                transform: dragging ? `translateY(${drag.dy}px) scale(1.02)` : `translateY(${shift(index)}px)`,
                transition: dragging ? "opacity 150ms" : drag ? "opacity 150ms, transform 160ms ease-out" : "opacity 150ms",
              }}
              grip={{
                onPointerDown: (e) => onDown(e, index),
                onPointerMove: (e) => onMove(e, index),
                onPointerUp: () => onUp(true),
                onPointerCancel: () => onUp(false),
                onLostPointerCapture: () => onUp(false), // after a normal release this is a no-op
                onKeyDown: (e) => onKey(e, index),
              }}
              onEdit={() => onEdit(item.exercise)}
              onRemoved={() => onRemoved(item.exercise, index)}
            />
          );
        })}
      </ol>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </>
  );
}

function RoutineRow({
  ref,
  itemId,
  exercise,
  imageUrl,
  canDrag,
  dragging,
  style,
  grip,
  onEdit,
  onRemoved,
}: {
  ref: (el: HTMLLIElement | null) => void;
  itemId: string;
  exercise: Exercise;
  imageUrl?: string;
  canDrag: boolean;
  dragging: boolean;
  style: CSSProperties;
  grip: {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onLostPointerCapture: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  };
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
    <li
      ref={ref}
      style={style}
      className={cn(
        "relative border-b border-line bg-surface-solid py-3 transition-opacity",
        pending && "opacity-50",
        dragging && "z-10 rounded-[3px] border border-accent shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8)]",
      )}
    >
      <div className="flex items-center gap-3">
        {canDrag && (
          <button
            type="button"
            data-grip
            aria-label={`Reorder ${exercise.name}: drag, or use the up and down arrow keys`}
            {...grip}
            className={cn(
              "-my-1 -ml-2 grid h-12 w-9 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-text active:cursor-grabbing",
              dragging && "text-accent",
            )}
          >
            <GripIcon size={18} />
          </button>
        )}
        {imageUrl ? <Photo src={imageUrl} size={48} /> : null}
        <button type="button" onClick={onEdit} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="block font-semibold wrap-anywhere">{exercise.name}</span>
          <span className="block truncate text-[13px] text-muted">
            {formatTarget(exercise.targetSets, exercise.repMin, exercise.repMax)}
            {exercise.notes ? ` · ${exercise.notes}` : ""}
          </span>
        </button>
        <div className="flex shrink-0 items-center">
          {/* Tapping the name edits too; phones skip this button to give the name room. */}
          <IconButton aria-label={`Edit ${exercise.name}`} onClick={onEdit} className="max-sm:hidden">
            <PencilIcon size={18} />
          </IconButton>
          <IconButton
            aria-label={`Remove ${exercise.name} from this day`}
            disabled={pending}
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
