"use client";

import { Clock } from "lucide-react";
import { cn, formatDuration } from "@/lib/utils";

interface TimerBadgeProps {
  secondsLeft: number;
  label?: string;
  dangerThresholdSec?: number;
}

export function TimerBadge({
  secondsLeft,
  label = "Time left",
  dangerThresholdSec = 60,
}: TimerBadgeProps) {
  const isDanger = secondsLeft <= dangerThresholdSec && secondsLeft > 0;
  const isExpired = secondsLeft <= 0;

  return (
    <div
      role="timer"
      aria-live="off"
      className={cn(
        "inline-flex min-w-[78px] items-center justify-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors",
        isExpired
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : isDanger
            ? "border-warning/50 bg-warning/10 text-warning"
            : "border-border bg-secondary/60 text-foreground"
      )}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">{label}:</span>
      <span>{formatDuration(secondsLeft)}</span>
    </div>
  );
}
