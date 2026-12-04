import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseKey, supabaseUrl } from "./env";

/**
 * Stateless client for sending password-reset emails.
 *
 * The cookie-based client uses PKCE, which only works if the link is opened in
 * the same browser that asked for it (and never for admin-sent resets). The
 * implicit flow returns the session in the link itself, so it works from any
 * device; /recover turns it into a cookie session.
 */
export function createImplicitClient() {
  return createClient<Database>(supabaseUrl(), supabaseKey(), {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
