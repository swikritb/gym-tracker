"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, inputClass } from "@/components/ui/field";
import { initialFormState } from "@/lib/action-state";
import { guardForm } from "@/lib/network";
import { refresh } from "@/features/local/store";
import { updateProfile } from "./actions";

// A lost connection shows a message instead of the error page.
const guardedUpdateProfile = guardForm(updateProfile);
// The screens read the name and timezone from the phone's copy: get it fresh at once.
const saveProfile: typeof guardedUpdateProfile = async (prev, data) => {
  const result = await guardedUpdateProfile(prev, data);
  if (result.ok) await refresh(true);
  return result;
};

export function ProfileForm({ displayName, timezone, timezones }: { displayName: string; timezone: string; timezones: string[] }) {
  const [state, action, pending] = useActionState(saveProfile, initialFormState);
  const [tz, setTz] = useState(timezone);
  const errors = state.fieldErrors ?? {};
  const options = timezones.includes(tz) ? timezones : [tz, ...timezones];

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Name" htmlFor="displayName" error={errors.displayName}>
        <Input id="displayName" name="displayName" defaultValue={displayName} maxLength={50} autoComplete="given-name" required />
      </Field>
      <Field
        label="Timezone"
        htmlFor="timezone"
        error={errors.timezone}
        hint={
          <button
            type="button"
            className="-my-3 inline-block py-3 underline underline-offset-4 hover:text-accent"
            onClick={() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone)}
          >
            Use this device’s timezone
          </button>
        }
      >
        <select id="timezone" name="timezone" value={tz} onChange={(e) => setTz(e.target.value)} className={inputClass}>
          {options.map((z) => (
            <option key={z} value={z}>
              {z.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </Field>
      <p className="text-[13px] text-muted">Your timezone decides when “today” starts, for workouts and streaks.</p>
      <FormMessage ok={state.ok} message={state.message} />
      <Button type="submit" disabled={pending} className="sm:self-start">
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
