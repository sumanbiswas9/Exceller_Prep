"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface UseCountdownOptions {
  initialSeconds: number;
  running: boolean;
  onExpire?: () => void;
}

/**
 * Pure deadline-calculation helper (exported for unit tests).
 * Computes whole remaining seconds from an absolute deadline timestamp.
 */
export function computeRemainingSeconds(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

/**
 * Drift-free countdown timer powered by absolute deadline timestamps.
 * Properly survives tab throttling, pause/resume, and guarantees onExpire runs once.
 */
export function useCountdown({
  initialSeconds,
  running,
  onExpire,
}: UseCountdownOptions) {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const remainingMsRef = useRef(Math.max(0, initialSeconds) * 1000);
  const deadlineMsRef = useRef<number | null>(null);
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    const ms = Math.max(0, initialSeconds) * 1000;
    remainingMsRef.current = ms;
    deadlineMsRef.current = running ? Date.now() + ms : null;
    expiredRef.current = false;
    setSecondsLeft(Math.ceil(ms / 1000));
    // Intentionally reset only when initialSeconds changes, not on pause/resume
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSeconds]);

  useEffect(() => {
    if (!running) {
      if (deadlineMsRef.current !== null) {
        remainingMsRef.current = Math.max(0, deadlineMsRef.current - Date.now());
        deadlineMsRef.current = null;
        setSecondsLeft(Math.ceil(remainingMsRef.current / 1000));
      }
      return;
    }

    if (expiredRef.current) return;

    const now = Date.now();
    if (deadlineMsRef.current === null) {
      deadlineMsRef.current = now + remainingMsRef.current;
    }

    const sync = () => {
      if (deadlineMsRef.current === null) return;
      const leftMs = Math.max(0, deadlineMsRef.current - Date.now());
      remainingMsRef.current = leftMs;
      const nextSec = Math.ceil(leftMs / 1000);
      setSecondsLeft((prev) => (prev === nextSec ? prev : nextSec));

      if (leftMs <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        deadlineMsRef.current = null;
        onExpireRef.current?.();
      }
    };

    sync();
    const id = window.setInterval(sync, 250);
    const onVisibility = () => {
      if (!document.hidden) sync();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [running]);

  const reset = useCallback(
    (nextSeconds = initialSeconds) => {
      const ms = Math.max(0, nextSeconds) * 1000;
      remainingMsRef.current = ms;
      expiredRef.current = false;
      deadlineMsRef.current = running ? Date.now() + ms : null;
      setSecondsLeft(Math.ceil(ms / 1000));
    },
    [initialSeconds, running]
  );

  return { secondsLeft, reset };
}
