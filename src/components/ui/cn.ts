import { extendTailwindMerge } from "tailwind-merge";

// Our own text sizes and colours, so `text-on-accent` isn't mistaken for a font size.
const merge = extendTailwindMerge({
  extend: {
    theme: { color: ["bg", "surface", "surface-solid", "line", "line-strong", "text", "muted", "accent", "on-accent", "danger", "missed"] },
  },
});

/**
 * Joins class names, skipping falsy values. Later classes win over earlier
 * ones they conflict with, so a component's `className="px-3"` really
 * replaces its default `px-5` (plain joining left that to CSS order).
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return merge(classes.filter(Boolean).join(" "));
}
