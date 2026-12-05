import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-display text-4xl">Forgot password?</h1>
      <p className="mt-2 mb-7 text-muted">Enter your email and we’ll send you a link to set a new one.</p>
      <ForgotPasswordForm />
      <p className="mt-6 text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="text-text underline underline-offset-4 hover:text-accent">
          Sign in
        </Link>
      </p>
    </>
  );
}
