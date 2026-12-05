export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/**
 * Photos are shrunk in the browser before upload (see lib/resize-image.ts), so this
 * is only a backstop. It stays well under Vercel's 4.5 MB request limit and the
 * Server Action body limit in next.config.ts.
 */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Longest side of an uploaded photo. Photos show at 48–64 px, so 400 px stays sharp on 3x screens (~30 KB). */
export const PHOTO_MAX_SIDE = 400;
