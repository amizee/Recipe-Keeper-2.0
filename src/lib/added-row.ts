import { useCallback, useEffect, useRef, useState } from "react";

/** How long a newly added row stays highlighted. Matches the row-added animation. */
const HIGHLIGHT_MS = 1200;

/**
 * Classes for an "add" button, so a tap visibly registers on touch screens:
 * it dips and tints while pressed.
 */
export const ADD_BUTTON_PRESS =
  "transition-[transform,background-color,color] active:scale-95 active:bg-accent-soft active:text-accent";

/** Classes for a row that was just added: a soft accent glow that fades out. */
export const ADDED_ROW = "animate-row-added";

/** A short buzz on phones that support it (Android); does nothing elsewhere. */
export function tapFeedback() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(10);
}

/**
 * Remembers which row was just added (by id or index) for as long as it's
 * highlighted, then forgets it, so moving or re-rendering it later doesn't
 * highlight it again.
 */
export function useJustAdded<T>() {
  const [added, setAdded] = useState<T | null>(null);
  useEffect(() => {
    if (added === null) return;
    const timer = setTimeout(() => setAdded(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [added]);

  const mark = useCallback((value: T) => {
    tapFeedback();
    setAdded(value);
  }, []);
  const clear = useCallback(() => setAdded(null), []);
  return [added, mark, clear] as const;
}

/**
 * For a row that may have just been added: when it first appears as new,
 * scrolls it into view and puts the cursor in its first text box.
 */
export function useRevealWhenAdded<E extends HTMLElement>(isNew: boolean) {
  const ref = useRef<E>(null);
  const wasNew = useRef(false);
  useEffect(() => {
    if (!isNew || wasNew.current) return;
    wasNew.current = true;
    const el = ref.current;
    if (!el) return;
    el.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea")?.focus({
      preventScroll: true,
    });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  }, [isNew]);
  return ref;
}
