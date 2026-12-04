import type { Metadata } from "next";
import { Recover } from "@/features/auth/recover";

export const metadata: Metadata = { title: "Reset password" };

/** Landing page for the password-reset email link. */
export default function RecoverPage() {
  return (
    <>
      <h1 className="font-display text-4xl">Reset password</h1>
      <Recover />
    </>
  );
}
