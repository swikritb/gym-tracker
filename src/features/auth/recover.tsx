"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";

/**
 * The reset link arrives as /recover#access_token=…&refresh_token=…&type=recovery
 * (or #error_description=… when expired). The fragment never reaches the server,
 * so the browser turns it into a cookie session, then moves on to /password.
 */
export function Recover() {
  const [error, setError] = useState<string | null>(null);
  // StrictMode runs effects twice in development; the first run clears the
  // hash, so only that run may read it.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    // Drop the tokens from the address bar and history straight away.
    window.history.replaceState(null, "", window.location.pathname);

    const run = async () => {
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      if (!accessToken || !refreshToken || params.get("type") !== "recovery") {
        throw new Error(params.get("error_description") ?? "This reset link is invalid.");
      }
      const { error } = await createBrowserSupabase().auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) throw error;
      window.location.replace("/password?reset=1");
    };
    run().catch((e: unknown) => setError(e instanceof Error ? e.message : "This reset link is invalid."));
  }, []);

  if (!error) {
    return (
      <p className="mt-3 text-muted" role="status">
        Checking your link…
      </p>
    );
  }
  return (
    <div className="mt-4" role="alert">
      <p className="text-danger">{error} Reset links work once and expire after an hour.</p>
      <Link href="/forgot-password" className="mt-4 inline-block underline underline-offset-4 hover:text-accent">
        Send a new link
      </Link>
    </div>
  );
}
