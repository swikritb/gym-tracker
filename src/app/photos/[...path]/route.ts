import { requireUser } from "@/lib/supabase/server";

const BUCKET = "exercise-images";

/**
 * Serves an exercise photo from the private bucket at a stable URL, so the
 * browser can cache it. Photo paths are `<user id>/<random uuid>.<ext>` and a
 * replaced photo gets a new path, so a cached copy never goes stale.
 * Row level security on storage still decides who can read it.
 */
export async function GET(_request: Request, { params }: RouteContext<"/photos/[...path]">) {
  const { path } = await params;
  const key = path.join("/");
  const { supabase, userId } = await requireUser();
  if (!key.startsWith(`${userId}/`)) return new Response("Not found", { status: 404 });

  const { data, error } = await supabase.storage.from(BUCKET).download(key);
  if (error || !data) return new Response("Not found", { status: 404 });

  return new Response(data, {
    headers: {
      "Content-Type": data.type || "image/jpeg",
      // Private: only this signed-in browser may keep it.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
