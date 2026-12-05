import "server-only";
import { headers } from "next/headers";
import { createImplicitClient } from "@/lib/supabase/implicit";

/**
 * The site's origin for links in emails. Supabase only redirects to URLs on its
 * allow list (Authentication → URL Configuration), falling back to the Site URL,
 * so a spoofed Host header can't send users elsewhere.
 */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Sends a password-reset email whose link lands on /recover. */
export async function sendPasswordResetEmail(email: string) {
  return createImplicitClient().auth.resetPasswordForEmail(email, { redirectTo: `${await requestOrigin()}/recover` });
}
