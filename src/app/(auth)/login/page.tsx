import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignInForm } from "@/features/auth/auth-forms";
import { GoogleButton, OrDivider } from "@/features/auth/google-button";
import { ClearCaches } from "@/features/pwa/clear-caches";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <ClearCaches />
      <h1 className="font-display text-4xl">Welcome back.</h1>
      <p className="mt-2 mb-7 text-muted">Sign in to log today’s workout.</p>
      <GoogleButton />
      <OrDivider />
      <Suspense fallback={<SignInForm />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
      <p className="mt-6 text-sm text-muted">
        New here?{" "}
        <Link href="/signup" className="text-text underline underline-offset-4 hover:text-accent">
          Create an account
        </Link>
      </p>
    </>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  return <SignInForm notice={typeof error === "string" ? NOTICES[error] : undefined} />;
}

const NOTICES: Record<string, string> = {
  confirm: "That confirmation link is invalid or expired. Try signing in, or sign up again.",
  google: "Google sign-in didn’t finish. Try again.",
  disabled: "This account has been disabled. Contact the app admin.",
};
