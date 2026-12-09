"use client";

import { useEffect } from "react";

/** Fields that bring up the on-screen keyboard (not ticks, file pickers or date pickers). */
const TYPING = new Set(["text", "number", "email", "password", "search", "tel", "url"]);

function opensKeyboard(el: Element | null) {
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && TYPING.has(el.type) && !el.readOnly;
}

/** The keyboard takes at least this much of the screen. */
const KEYBOARD_MIN = 120;

/**
 * Sets `data-keyboard` on <html> while the on-screen keyboard is up, so fixed
 * bars (bottom nav, Finish bar) can step aside: on Android the page shrinks
 * above the keyboard and they would otherwise cover the field.
 *
 * "Up" = a text field has focus and the visible area is shorter than the
 * tallest it's been (Android's back gesture hides the keyboard but leaves the
 * field focused, so focus alone isn't enough).
 */
export function KeyboardWatcher() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    let width = window.innerWidth;
    let tallest = vv?.height ?? window.innerHeight;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const update = () => {
      const height = vv?.height ?? window.innerHeight;
      // Rotated or resized: start measuring again.
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        tallest = height;
      }
      tallest = Math.max(tallest, height);
      const shrunk = !vv || tallest - height > KEYBOARD_MIN;
      if (opensKeyboard(document.activeElement) && shrunk) root.dataset.keyboard = "";
      else delete root.dataset.keyboard;
    };
    // The keyboard animates in after focus; check again once it has.
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 300);
    };
    const onFocus = () => {
      update();
      later();
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", later);
    vv?.addEventListener("resize", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", later);
      vv?.removeEventListener("resize", update);
      delete root.dataset.keyboard;
    };
  }, []);
  return null;
}
