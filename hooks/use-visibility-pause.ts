"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Auto-pauses active hiring-assessment trials when the browser tab loses focus
 * or becomes hidden, logging focus-loss events for proctoring telemetry.
 */
export function useVisibilityPause(
  active: boolean,
  onAutoPause: () => void
) {
  const [blurCount, setBlurCount] = useState(0);
  const callbackRef = useRef(onAutoPause);
  callbackRef.current = onAutoPause;

  useEffect(() => {
    if (!active) return;

    const triggerPause = () => {
      setBlurCount((prev) => prev + 1);
      callbackRef.current();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        triggerPause();
      }
    };

    const handleBlur = () => {
      triggerPause();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
    };
  }, [active]);

  const resetBlurCount = () => setBlurCount(0);

  return { blurCount, resetBlurCount };
}
