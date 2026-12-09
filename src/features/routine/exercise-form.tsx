"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImageIcon } from "@/components/icons";
import { Photo } from "@/components/ui/photo";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, FormMessage, Input, inputClass } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import type { FormState } from "@/lib/action-state";
import { resizeImage } from "@/lib/resize-image";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, PHOTO_MAX_SIDE } from "@/lib/image-limits";
import type { Exercise, Weekday } from "@/types/domain";
import { WEEKDAY_LONG } from "@/lib/dates";
import { sameExerciseName, similarExercises } from "@/lib/exercise-name";
import { formatTarget } from "@/lib/format";
import { dispatch } from "@/features/local/store";
import { putPhoto } from "@/features/local/photos";
import { uuid } from "@/lib/uuid";

/** Same rules as the server (schemas/routine), checked here so the form works offline. */
function check(
  data: FormData,
): { ok: true; name: string; targetSets: number; repMin: number; repMax: number; notes: string | null } | { ok: false; state: FormState } {
  const fieldErrors: Record<string, string[]> = {};
  const name = String(data.get("name") ?? "").trim();
  if (!name) fieldErrors.name = ["Give it a name"];
  else if (name.length > 80) fieldErrors.name = ["Keep it under 80 characters"];
  const int = (key: string, min: number, max: number, low: string, high: string) => {
    const n = Number(data.get(key));
    if (!Number.isInteger(n) || n < min) fieldErrors[key] = [low];
    else if (n > max) fieldErrors[key] = [high];
    return n;
  };
  const targetSets = int("targetSets", 1, 20, "At least 1 set", "Max 20 sets");
  const repMin = int("repMin", 1, 100, "At least 1 rep", "Max 100 reps");
  const repMax = int("repMax", 1, 100, "At least 1 rep", "Max 100 reps");
  if (!fieldErrors.repMin && !fieldErrors.repMax && repMax < repMin) fieldErrors.repMax = ["Max reps must be ≥ min reps"];
  const notes = String(data.get("notes") ?? "").trim();
  if (notes.length > 500) fieldErrors.notes = ["Keep it under 500 characters"];
  if (Object.keys(fieldErrors).length) return { ok: false, state: { ok: false, fieldErrors, message: "Please fix the highlighted fields." } };
  return { ok: true, name, targetSets, repMin, repMax, notes: notes || null };
}

type Props = {
  exercise?: Exercise;
  imageUrl?: string | null;
  weekday: Weekday;
  /** All the user's exercises, to catch duplicate names. */
  library: Exercise[];
  /** Exercise ids already on `weekday`. */
  onDay: string[];
  onDone: () => void;
};

export function ExerciseForm({ exercise, imageUrl, weekday, library, onDay, onDone }: Props) {
  const [state, setState] = useState<FormState>({ ok: true });
  const [removeImage, setRemoveImage] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  // A newly picked photo and its preview. Kept here rather than read from the
  // file input: React empties the form's fields after every submit, even a
  // failed one, so the input alone would lose the photo while it still showed.
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);
  const [name, setName] = useState(exercise?.name ?? "");
  const errors = state.fieldErrors ?? {};
  const busy = preparing;

  // One exercise per name, so history and PRs never split in two.
  const others = library.filter((e) => e.id !== exercise?.id);
  // Only a new or changed name is checked, so an older duplicate can still be edited.
  const renamed = !exercise || !sameExerciseName(exercise.name, name);
  const duplicate = renamed ? others.find((e) => sameExerciseName(e.name, name)) : undefined;
  const similar = duplicate ? [] : similarExercises(others, name);

  /** Already in the library: just put it on this day (works offline). */
  function addExisting(id: string) {
    dispatch({ t: "addItems", weekday, items: [{ itemId: uuid(), exerciseId: id }] });
    onDone();
  }

  /**
   * Saved on the phone at once (shows everywhere) and sent when there's signal,
   * photo included: it waits on the phone, shrunk so it never hits the upload limit.
   */
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || duplicate) return;
    setPhotoError(undefined);
    const fields = check(new FormData(e.currentTarget));
    if (!fields.ok) return setState(fields.state);
    let photo: string | null = null;
    const image = picked?.file;
    if (image && image.size > 0) {
      if (!(IMAGE_TYPES as readonly string[]).includes(image.type)) return setPhotoError("Photo must be a JPG, PNG or WebP.");
      setPreparing(true);
      try {
        const small = await resizeImage(image, PHOTO_MAX_SIDE);
        if (small.size > MAX_IMAGE_BYTES) return setPhotoError("That photo is too large. Try a smaller one or a screenshot of it.");
        photo = await putPhoto(small);
      } catch {
        return setPhotoError("Couldn’t keep that photo on this phone. Try another one.");
      } finally {
        setPreparing(false);
      }
    }
    const { name, targetSets, repMin, repMax, notes } = fields;
    const id = exercise?.id ?? uuid();
    const values = { id, name, targetSets, repMin, repMax, notes, imagePath: exercise?.imagePath ?? null };
    dispatch({ t: "exercise", exercise: values, photo, removePhoto: removeImage && !photo, create: !exercise });
    if (!exercise) dispatch({ t: "addItems", weekday, items: [{ itemId: uuid(), exerciseId: id }] });
    onDone();
  }

  function onDelete() {
    if (!exercise) return;
    if (!window.confirm(`Delete “${exercise.name}” from every day? Its logged history will be deleted too.`)) return;
    dispatch({ t: "exerciseDelete", exerciseId: exercise.id });
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Exercise name" htmlFor="ex-name" error={errors.name}>
        <Input
          id="ex-name"
          name="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Bench Press"
          autoComplete="off"
          autoCapitalize="words"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(errors.name)}
        />
      </Field>

      {duplicate && (
        <div role="status" className="-mt-2 rounded-[3px] border border-accent/50 bg-accent/8 p-3.5">
          <p className="text-sm">
            You already have <span className="font-semibold">{duplicate.name}</span>
            <span className="text-muted"> · {formatTarget(duplicate.targetSets, duplicate.repMin, duplicate.repMax)}</span>
          </p>
          {exercise ? (
            <p className="mt-1 text-[13px] text-muted">Pick a different name — two exercises can’t share one.</p>
          ) : onDay.includes(duplicate.id) ? (
            <p className="mt-1 text-[13px] text-muted">It’s already on {WEEKDAY_LONG[weekday]}.</p>
          ) : (
            <Button variant="ghost" onClick={() => addExisting(duplicate.id)} disabled={busy} className="mt-2.5 min-h-10 w-full sm:w-auto">
              {`Add it to ${WEEKDAY_LONG[weekday]}`}
            </Button>
          )}
        </div>
      )}
      {!exercise && similar.length > 0 && <p className="-mt-2 text-[13px] text-muted">Similar: {similar.map((e) => e.name).join(", ")}</p>}

      <div className="grid grid-cols-3 gap-3">
        <Field label="Sets" htmlFor="ex-sets" error={errors.targetSets}>
          <Input
            id="ex-sets"
            name="targetSets"
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            defaultValue={exercise?.targetSets ?? 3}
            aria-invalid={Boolean(errors.targetSets)}
          />
        </Field>
        <Field label="Min reps" htmlFor="ex-repmin" error={errors.repMin}>
          <Input
            id="ex-repmin"
            name="repMin"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            defaultValue={exercise?.repMin ?? 8}
            aria-invalid={Boolean(errors.repMin)}
          />
        </Field>
        <Field label="Max reps" htmlFor="ex-repmax" error={errors.repMax}>
          <Input
            id="ex-repmax"
            name="repMax"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            defaultValue={exercise?.repMax ?? 12}
            aria-invalid={Boolean(errors.repMax)}
          />
        </Field>
      </div>

      <Field label="Notes (optional)" htmlFor="ex-notes" error={errors.notes}>
        <textarea
          id="ex-notes"
          name="notes"
          rows={2}
          maxLength={500}
          defaultValue={exercise?.notes ?? ""}
          placeholder="Seat height 4, pause at the bottom…"
          className={cn(inputClass, "h-auto py-3")}
        />
      </Field>

      <Field
        label="Photo (optional)"
        htmlFor="ex-image"
        hint="JPG, PNG or WebP. Large photos are shrunk automatically."
        error={photoError ? [photoError] : undefined}
      >
        <div className="flex items-center gap-3">
          {picked ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of a picked file
            <img src={picked.url} alt="" className="size-16 shrink-0 rounded-[3px] border border-line-strong object-cover" />
          ) : imageUrl && !removeImage ? (
            <Photo src={imageUrl} size={64} />
          ) : (
            <span className="grid size-16 shrink-0 place-items-center rounded-[3px] border border-dashed border-line-strong text-muted">
              <ImageIcon size={22} />
            </span>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <label
              htmlFor="ex-image"
              className={cn(buttonClass("ghost"), "min-h-11 cursor-pointer px-4 has-focus-visible:outline-2 has-focus-visible:outline-accent")}
            >
              {picked || (imageUrl && !removeImage) ? "Change photo" : "Choose photo"}
              <input
                ref={fileRef}
                id="ex-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setPhotoError(undefined);
                  setPicked(file ? { file, url: URL.createObjectURL(file) } : null);
                  if (file) setRemoveImage(false); // a new photo replaces the old one
                }}
              />
            </label>
            {(picked || (imageUrl && !removeImage)) && (
              <button
                type="button"
                onClick={() => {
                  if (picked) {
                    setPicked(null);
                    if (fileRef.current) fileRef.current.value = "";
                  } else {
                    setRemoveImage(true);
                  }
                }}
                className="min-h-11 text-sm text-muted underline underline-offset-4 hover:text-danger"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </Field>

      <FormMessage ok={state.ok} message={state.message} />

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
        {exercise ? (
          <Button variant="danger" onClick={onDelete} disabled={busy}>
            Delete exercise
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy || Boolean(duplicate)}>
          {preparing ? "Preparing photo…" : exercise ? "Save changes" : "Add exercise"}
        </Button>
      </div>
    </form>
  );
}
