"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/field";
import { initialFormState } from "@/lib/action-state";
import { guardForm } from "@/lib/network";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";

// A lost connection shows a message instead of the error page.
const guardedSignIn = guardForm(signIn);
const guardedSignUp = guardForm(signUp);
const guardedRequestPasswordReset = guardForm(requestPasswordReset);
const guardedUpdatePassword = guardForm(updatePassword);

export function SignInForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState(guardedSignIn, initialFormState);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {notice && <FormMessage ok={false} message={notice} />}
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={Boolean(errors.email)} />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        error={errors.password}
        hint={
          <Link href="/forgot-password" className="-my-3 inline-block py-3 underline underline-offset-4 hover:text-accent">
            Forgot password?
          </Link>
        }
      >
        <Input id="password" name="password" type="password" autoComplete="current-password" required aria-invalid={Boolean(errors.password)} />
      </Field>
      <FormMessage ok={state.ok} message={state.fieldErrors ? undefined : state.message} />
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(guardedSignUp, initialFormState);
  // Capture the device timezone at submit time so "today" matches the user's clock.
  const submit = (formData: FormData) => {
    formData.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    action(formData);
  };
  const errors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="card p-6" role="status">
        <p className="font-semibold">Almost there</p>
        <p className="mt-1 text-sm text-muted">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Name" htmlFor="displayName" error={errors.displayName}>
        <Input id="displayName" name="displayName" autoComplete="given-name" required maxLength={50} aria-invalid={Boolean(errors.displayName)} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={Boolean(errors.email)} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password} hint="At least 8 characters">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} aria-invalid={Boolean(errors.password)} />
      </Field>
      <FormMessage ok={false} message={state.fieldErrors ? undefined : state.message} />
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(guardedRequestPasswordReset, initialFormState);
  const errors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="card p-6" role="status">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1 text-sm text-muted">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={Boolean(errors.email)} />
      </Field>
      <FormMessage ok={false} message={state.fieldErrors ? undefined : state.message} />
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? "Sending..." : "Send reset link"}
      </Button>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(guardedUpdatePassword, initialFormState);
  const errors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div role="status" className="flex flex-col items-start gap-4">
        <p className="font-semibold text-accent">{state.message}</p>
        <Link href="/" className="underline underline-offset-4 hover:text-accent">
          Go to today&apos;s workout
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field label="New password" htmlFor="password" error={errors.password} hint="At least 8 characters">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} aria-invalid={Boolean(errors.password)} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={errors.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required aria-invalid={Boolean(errors.confirm)} />
      </Field>
      <FormMessage ok={false} message={state.fieldErrors ? undefined : state.message} />
      <Button type="submit" disabled={pending} className="mt-1 w-full sm:w-auto">
        {pending ? "Saving..." : "Save new password"}
      </Button>
    </form>
  );
}
