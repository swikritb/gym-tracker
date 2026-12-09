"use client";

import { useEffect } from "react";

/** Fields that bring up the on-screen keyboard (not ticks, file pickers or date pickers). */
const TYPING = new Set(["text", "number", "email", "password", "search", "tel", "url"]);

function opensKeyboard(el: EventTarget | null) {
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && TYPING.has(el.type) && !el.readOnly;
}

/**
 * Sets `data-keyboard` on <html> while a text field is focused on a touch screen,
 * so fixed bars (bottom nav, Finish bar) can step aside: on Android the page
 * shrinks above the keyboard and they would otherwise cover the field.
 */
export function KeyboardWatcher() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const update = () => {
      if (opensKeyboard(document.activeElement)) root.dataset.keyboard = "";
      else delete root.dataset.keyboard;
    };
    // focusout fires before the next field gets focus; wait a tick so moving
    // between fields doesn't flash the bars back in.
    const onFocusOut = () => setTimeout(update, 50);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", onFocusOut);
      delete root.dataset.keyboard;
    };
  }, []);
  return null;
}
