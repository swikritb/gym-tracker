"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { XIcon } from "@/components/icons";

const CLOSE_DISTANCE = 110; // px dragged down to close

/** Open sheets; the page scrolls again only when the last one closes. */
let locks = 0;

/**
 * Modal built on the native <dialog> (focus trap, Esc to close, top layer).
 * Bottom sheet on phones, centered panel on larger screens.
 *
 * Phones: drag the top bar down to close, and the sheet lifts above the
 * on-screen keyboard (iOS doesn't resize the page for it, so it would cover
 * the form's lower fields and buttons).
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Keyboard height, and the visible height above it (both from the visual viewport).
  const [keyboard, setKeyboard] = useState(0);
  const [visible, setVisible] = useState(0);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);
  // Header height, as --sheet-head, so content can stick just below it (e.g. a search box).
  const headRef = useRef<HTMLDivElement>(null);
  const [head, setHead] = useState(0);
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHead(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The page behind stays put while the sheet is open (iOS otherwise scrolls it
  // when a swipe inside the sheet reaches its end).
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    if (locks++ === 0) root.style.overflow = "hidden";
    return () => {
      if (--locks === 0) root.style.overflow = "";
    };
  }, [open]);

  // Height of the on-screen keyboard, from the visual viewport.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return;
    const update = () => {
      // Pinch-zoomed: the visual viewport shrinks without any keyboard; leave the sheet alone.
      if (vv.scale > 1.01) {
        setKeyboard(0);
        return;
      }
      setKeyboard(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
      setVisible(Math.round(vv.height));
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      setKeyboard(0);
    };
  }, [open]);

  const onDragStart = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("button")) return;
    dragStart.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) return;
    setDrag(Math.max(0, e.clientY - dragStart.current));
  };
  const onDragEnd = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (drag > CLOSE_DISTANCE) onClose();
    setDrag(0);
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // backdrop tap
      }}
      aria-label={title}
      style={{
        ["--sheet-head" as string]: `${head}px`,
        marginBottom: keyboard || undefined,
        // Fit the part of the screen above the keyboard. iOS also scrolls the screen up
        // (offsetTop) to show the field, so the full page height would push the
        // sheet's top, and its first field, off the top.
        maxHeight: keyboard ? `${visible - 12}px` : undefined,
        transform: drag ? `translateY(${drag}px)` : undefined,
        transition: drag ? "none" : "transform 200ms ease-out",
      }}
      className="m-0 mt-auto max-h-[92dvh] max-sm:animate-sheet backdrop:animate-fade w-full max-w-none overflow-y-auto overscroll-contain rounded-t-xl border border-line-strong bg-surface-solid p-0 text-text backdrop:bg-black/75 sm:backdrop:backdrop-blur-sm sm:m-auto sm:max-w-lg sm:rounded"
    >
      <div
        ref={headRef}
        className="sticky top-0 z-10 touch-none border-b border-line bg-surface-solid sm:touch-auto"
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
      >
        {/* Drag handle (phones) */}
        <span className="mx-auto mt-2 block h-1 w-10 rounded-full bg-text/20 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between px-5 pt-1 pb-3 sm:pt-3">
          <h2 className="min-w-0 truncate text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center text-muted hover:text-text">
            <XIcon size={20} />
          </button>
        </div>
      </div>
      <div className="px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
