"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shows `value`, animating from the previous value whenever it changes
 * (e.g. the streak ticking up after a workout). The first render shows the
 * real value straight away, so nothing flashes on load. No animation with
 * reduced motion.
 */
export function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  // Only set while an animation is running; otherwise `value` is shown as is.
  const [tween, setTween] = useState<number | null>(null);
  const prev = useRef(value);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      if (p < 1) {
        setTween(Math.round(from + (value - from) * (1 - (1 - p) ** 3)));
        frame = requestAnimationFrame(tick);
      } else {
        setTween(null);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setTween(null);
    };
  }, [value, duration]);

  return <>{tween ?? value}</>;
}
