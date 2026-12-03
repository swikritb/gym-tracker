"use client";

import Image from "next/image";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, inputClass } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { initialFormState } from "@/lib/action-state";
import type { Exercise, Weekday } from "@/types/domain";
import { deleteExercise, saveExercise } from "./actions";

type Props = {
  exercise?: Exercise;
  imageUrl?: string | null;
  weekday: Weekday;
  onDone: () => void;
};

export function ExerciseForm({ exercise, imageUrl, weekday, onDone }: Props) {
  const [state, action, pending] = useActionState(saveExercise, initialFormState);
  const [removeImage, setRemoveImage] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string>();
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  function onDelete() {
    if (!exercise) return;
    if (!window.confirm(`Delete “${exercise.name}” from every day? Its logged history will be deleted too.`)) return;
    startDelete(async () => {
      const res = await deleteExercise(exercise.id);
      if (res.ok) onDone();
      else setDeleteError(res.message);
    });
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {exercise && <input type="hidden" name="id" value={exercise.id} />}
      <input type="hidden" name="weekday" value={weekday} />

      <Field label="Exercise name" htmlFor="ex-name" error={errors.name}>
        <Input
          id="ex-name"
          name="name"
          required
          maxLength={80}
          defaultValue={exercise?.name}
          placeholder="e.g. Bench Press"
          autoComplete="off"
          aria-invalid={Boolean(errors.name)}
        />
      </Field>

      <div className="grid grid-cols-3 gap-3">
        <Field label="Sets" htmlFor="ex-sets" error={errors.targetSets}>
          <Input id="ex-sets" name="targetSets" type="number" inputMode="numeric" min={1} max={20} defaultValue={exercise?.targetSets ?? 3} aria-invalid={Boolean(errors.targetSets)} />
        </Field>
        <Field label="Min reps" htmlFor="ex-repmin" error={errors.repMin}>
          <Input id="ex-repmin" name="repMin" type="number" inputMode="numeric" min={1} max={100} defaultValue={exercise?.repMin ?? 8} aria-invalid={Boolean(errors.repMin)} />
        </Field>
        <Field label="Max reps" htmlFor="ex-repmax" error={errors.repMax}>
          <Input id="ex-repmax" name="repMax" type="number" inputMode="numeric" min={1} max={100} defaultValue={exercise?.repMax ?? 12} aria-invalid={Boolean(errors.repMax)} />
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

      <Field label="Photo (optional)" htmlFor="ex-image" hint="JPG, PNG or WebP, up to 5 MB">
        {imageUrl && !removeImage && (
          <div className="mb-2 flex items-center gap-3">
            <Image src={imageUrl} alt="" width={64} height={64} unoptimized className="size-16 rounded-[3px] border border-line object-cover" />
            <button type="button" onClick={() => setRemoveImage(true)} className="text-sm text-muted underline underline-offset-4 hover:text-danger">
              Remove photo
            </button>
          </div>
        )}
        <input type="hidden" name="removeImage" value={removeImage ? "true" : "false"} />
        <input
          id="ex-image"
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="text-sm text-muted file:mr-3 file:h-10 file:rounded-[3px] file:border file:border-line-strong file:bg-transparent file:px-3 file:text-text"
        />
      </Field>

      <FormMessage ok={state.ok} message={state.message} />
      {deleteError && <FormMessage ok={false} message={deleteError} />}

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
        {exercise ? (
          <Button variant="danger" onClick={onDelete} disabled={deleting || pending}>
            {deleting ? "Deleting…" : "Delete exercise"}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={pending || deleting}>
          {pending ? "Saving…" : exercise ? "Save changes" : "Add exercise"}
        </Button>
      </div>
    </form>
  );
}
