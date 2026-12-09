"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ImageIcon } from "@/components/icons";
import { Photo } from "@/components/ui/photo";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, FormMessage, Input, inputClass } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { initialFormState } from "@/lib/action-state";
import { callAction, guardForm, OFFLINE_MESSAGE } from "@/lib/network";
import { resizeImage } from "@/lib/resize-image";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, PHOTO_MAX_SIDE } from "@/lib/image-limits";
import type { Exercise, Weekday } from "@/types/domain";
import { WEEKDAY_LONG } from "@/lib/dates";
import { sameExerciseName, similarExercises } from "@/lib/exercise-name";
import { formatTarget } from "@/lib/format";
import { addExistingToDay, deleteExercise, saveExercise } from "./actions";

// A lost connection shows a message instead of the error page.
const guardedSaveExercise = guardForm(saveExercise);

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
  const [state, action, pending] = useActionState(guardedSaveExercise, initialFormState);
  const [removeImage, setRemoveImage] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  // A newly picked photo and its preview. Kept here rather than read from the
  // file input: React empties the form's fields after every submit, even a
  // failed one, so the input alone would lose the photo while it still showed.
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);
  const [name, setName] = useState(exercise?.name ?? "");
  const [adding, startAdding] = useTransition();
  const [addError, setAddError] = useState<string>();
  const errors = state.fieldErrors ?? {};
  const busy = pending || preparing || adding;

  // One exercise per name, so history and PRs never split in two.
  const others = library.filter((e) => e.id !== exercise?.id);
  // Only a new or changed name is checked, so an older duplicate can still be edited.
  const renamed = !exercise || !sameExerciseName(exercise.name, name);
  const duplicate = renamed ? others.find((e) => sameExerciseName(e.name, name)) : undefined;
  const similar = duplicate ? [] : similarExercises(others, name);

  function addExisting(id: string) {
    setAddError(undefined);
    const fd = new FormData();
    fd.set("weekday", String(weekday));
    fd.append("exerciseId", id);
    startAdding(async () => {
      const res = await callAction(() => addExistingToDay(initialFormState, fd), { ok: false, message: OFFLINE_MESSAGE });
      if (res.ok) onDone();
      else setAddError(res.message);
    });
  }

  // Shrink the photo before upload so it never hits the request size limit
  // (which would fail before the server could return a friendly error).
  async function submit(formData: FormData) {
    setPhotoError(undefined);
    const image = picked?.file;
    if (image && image.size > 0) {
      if (!(IMAGE_TYPES as readonly string[]).includes(image.type)) {
        setPhotoError("Photo must be a JPG, PNG or WebP.");
        return;
      }
      setPreparing(true);
      const small = await resizeImage(image, PHOTO_MAX_SIDE);
      setPreparing(false);
      if (small.size > MAX_IMAGE_BYTES) {
        setPhotoError("That photo is too large. Try a smaller one or a screenshot of it.");
        return;
      }
      formData.set("image", small);
    }
    startTransition(() => action(formData));
  }

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  function onDelete() {
    if (!exercise) return;
    if (!window.confirm(`Delete “${exercise.name}” from every day? Its logged history will be deleted too.`)) return;
    startDelete(async () => {
      const res = await callAction(() => deleteExercise(exercise.id), { ok: false, message: OFFLINE_MESSAGE });
      if (res.ok) onDone();
      else setDeleteError(res.message);
    });
  }

  return (
    <form action={submit} className="flex flex-col gap-4" noValidate>
      {exercise && <input type="hidden" name="id" value={exercise.id} />}
      <input type="hidden" name="weekday" value={weekday} />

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
              {adding ? "Adding…" : `Add it to ${WEEKDAY_LONG[weekday]}`}
            </Button>
          )}
          {addError && <p className="mt-2 text-[13px] text-danger">{addError}</p>}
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
        <input type="hidden" name="removeImage" value={removeImage ? "true" : "false"} />
      </Field>

      <FormMessage ok={state.ok} message={state.message} />
      {deleteError && <FormMessage ok={false} message={deleteError} />}

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
        {exercise ? (
          <Button variant="danger" onClick={onDelete} disabled={deleting || busy}>
            {deleting ? "Deleting…" : "Delete exercise"}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy || deleting || Boolean(duplicate)}>
          {preparing ? "Preparing photo…" : pending ? "Saving…" : exercise ? "Save changes" : "Add exercise"}
        </Button>
      </div>
    </form>
  );
}
