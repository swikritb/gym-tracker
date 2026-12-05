import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/features/auth/auth-forms";
import { GoogleButton, OrDivider } from "@/features/auth/google-button";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="font-display text-4xl">Start your streak.</h1>
      <p className="mt-2 mb-7 text-muted">Plan your week, log your lifts, watch the numbers climb.</p>
      <GoogleButton />
      <OrDivider />
      <SignUpForm />
      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-text underline underline-offset-4 hover:text-accent">
          Sign in
        </Link>
      </p>
    </>
  );
}
