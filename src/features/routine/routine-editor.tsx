"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { GripIcon, PencilIcon, PlusIcon, XIcon } from "@/components/icons";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import { Photo } from "@/components/ui/photo";
import { Sheet } from "@/components/ui/sheet";
import { Toast, useToast } from "@/components/ui/toast";
import { WEEKDAY_LONG, WEEKDAY_SHORT } from "@/lib/dates";
import { formatTarget } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import type { RoutineDayWithItems } from "@/features/local/types";
import type { Exercise, Weekday } from "@/types/domain";
import { dispatch } from "@/features/local/store";
import { uuid } from "@/lib/uuid";
import { ExerciseForm } from "./exercise-form";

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
        onClick: () => dispatch({ t: "restoreItem", weekday, exerciseId: exercise.id, index, itemId: uuid() }),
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
              <span className={cn("max-w-full truncate text-[11px] sm:text-xs", rest ? "text-text/70" : "font-semibold")}>
                {rest ? "Rest" : d.title || `${d.items.length} ex`}
              </span>
              {/* Today: a bar along the bottom edge, like the bottom nav's current tab. */}
              {d.weekday === todayWeekday && (
                <span className="absolute inset-x-2 bottom-1 h-0.5 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]">
                  <span className="sr-only">Today</span>
                </span>
              )}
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
/** How long a finger rests on a grip before the row is picked up (shorter would catch scrolls). */
const HOLD_MS = 250;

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
  const [drag, setDragState] = useState<Drag | null>(null);
  // A changed list (a save, add, remove, or the server's version): show it. Not a
  // remount, so a focused grip keeps focus between arrow-key moves. Compared by
  // content (the store hands out new arrays on every update), and never mid-drag.
  const sig = initial.map((i) => `${i.itemId}:${i.exercise.id}:${i.exercise.name}:${i.exercise.imagePath ?? ""}:${i.exercise.targetSets}`).join("|");
  const [base, setBase] = useState(sig);
  if (sig !== base && !drag) {
    setBase(sig);
    setItems(initial);
  }
  // Mirrored in a ref: a fast flick's move/release can arrive before React re-renders.
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  // Measured at pick-up: where each row sits on the page.
  const geo = useRef<{ tops: number[]; heights: number[]; startY: number; startScroll: number; pointerY: number; moved: boolean } | null>(null);
  const frame = useRef(0);
  /**
   * A finger on a grip: waiting to see if it's a hold (drag) or the start of a
   * scroll. Touch only — a mouse or pen drags at once.
   */
  const pending = useRef<{ pointerId: number; startY: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const cancelPending = () => {
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
  };
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      cancelPending();
    },
    [],
  );
  // While a row is held or dragged, the finger moves the row, not the page.
  // (Grips leave scrolling on, so a swipe that starts on one still scrolls.)
  useEffect(() => {
    const stop = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, []);

  /** Shown at once and saved on the phone, then sent (works offline). */
  function save(next: Item[]) {
    setItems(next);
    dispatch({ t: "reorder", weekday, itemIds: next.map((i) => i.itemId) });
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
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelPending();
    const grip = e.currentTarget;
    const { pointerId, clientY } = e;
    if (e.pointerType === "touch") {
      // Hold still a moment to pick the row up; moving first means scrolling.
      pending.current = { pointerId, startY: clientY, timer: setTimeout(() => pickUp(grip, pointerId, clientY, index), HOLD_MS) };
      return;
    }
    e.preventDefault();
    pickUp(grip, pointerId, clientY, index);
  };
  /** Start dragging the row (after a hold on touch). */
  const pickUp = (grip: HTMLButtonElement, pointerId: number, clientY: number, index: number) => {
    pending.current = null;
    try {
      grip.setPointerCapture(pointerId); // keep getting moves when the finger leaves the grip
    } catch {
      return; // the finger is gone, or without capture the release could be missed and the drag would stick
    }
    const e = { clientY };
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
    // Moved before the hold finished: it's a scroll, not a drag.
    if (pending.current?.pointerId === e.pointerId && Math.abs(e.clientY - pending.current.startY) > 8) cancelPending();
    if (!geo.current || dragRef.current?.index !== index) return;
    geo.current.pointerY = e.clientY;
    if (Math.abs(e.clientY - geo.current.startY) > 8) geo.current.moved = true;
    follow(index);
  };
  /** Let go: save the new place. Cancelled (call, system gesture): the row goes back, nothing saved. */
  const onUp = (commit: boolean) => {
    cancelPending();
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
      {items.length > 1 && <p className="mt-2 text-[12px] text-muted">Hold a row’s grip, then drag to reorder.</p>}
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
  return (
    <li
      ref={ref}
      style={style}
      className={cn(
        "relative border-b border-line bg-surface-solid py-3 transition-opacity",
        dragging && "z-10 rounded-[3px] border border-accent shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8)]",
      )}
    >
      <div className="flex items-center gap-3">
        {canDrag && (
          <button
            type="button"
            data-grip
            aria-label={`Reorder ${exercise.name}: hold and drag, or use the up and down arrow keys`}
            {...grip}
            onContextMenu={(e) => e.preventDefault()} // a long press picks the row up, not a menu
            className={cn(
              "-my-1 -ml-3 grid h-12 w-11 shrink-0 cursor-grab touch-pan-y place-items-center [-webkit-touch-callout:none] select-none text-muted hover:text-text active:cursor-grabbing",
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
            onClick={() => {
              dispatch({ t: "removeItem", itemId });
              onRemoved();
            }}
          >
            <XIcon size={18} />
          </IconButton>
        </div>
      </div>
    </li>
  );
}

function DayTitleForm({ weekday, title }: { weekday: Weekday; title: string | null }) {
  const [value, setValue] = useState(title ?? "");
  // `title` follows the phone's copy, so it matches as soon as this is saved.
  const dirty = value.trim() !== (title ?? "");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const t = value.trim();
        dispatch({ t: "dayTitle", weekday, title: t === "" ? null : t });
        setValue(t);
        (document.activeElement as HTMLElement | null)?.blur(); // close the keyboard
      }}
      className="mb-3 flex flex-wrap gap-2"
    >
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
        <Button type="submit" variant="ghost" className="shrink-0">
          Save
        </Button>
      )}
    </form>
  );
}

function LibraryPicker({ weekday, library, onDay, onDone }: { weekday: Weekday; library: Exercise[]; onDay: string[]; onDone: () => void }) {
  // In the order ticked (ticks hidden by the search still count).
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");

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
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (picked.length === 0) return;
        // Ids made here, so later changes (offline too) can refer to these items.
        dispatch({ t: "addItems", weekday, items: picked.map((exerciseId) => ({ itemId: uuid(), exerciseId })) });
        onDone();
      }}
      className="flex flex-col gap-4"
    >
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
      {/* Solid footer pinned to the bottom of the sheet, so the list never shows through the (dimmed) button. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] border-t border-line bg-surface-solid px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <Button type="submit" disabled={picked.length === 0} className="w-full">
          {picked.length === 0 ? "Pick exercises to add" : `Add ${picked.length} ${picked.length === 1 ? "exercise" : "exercises"}`}
        </Button>
      </div>
    </form>
  );
}
