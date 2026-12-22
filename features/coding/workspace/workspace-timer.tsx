"use client";

import React from "react";
import { useCountdown } from "@/hooks/use-countdown";
import { TimerBadge } from "@/components/assessment/timer-badge";

/**
 * Isolated countdown component so 1-second timer ticks never re-render
 * the parent coding workspace, editor, console, or problem panes.
 */
export const WorkspaceTimer = React.memo(function WorkspaceTimer({
  durationSeconds,
  dangerThresholdSec,
  onExpire,
}: {
  durationSeconds: number;
  dangerThresholdSec: number;
  onExpire: () => void;
}) {
  const { secondsLeft } = useCountdown({
    initialSeconds: durationSeconds,
    running: true,
    onExpire,
  });

  return (
    <TimerBadge
      secondsLeft={secondsLeft}
      dangerThresholdSec={dangerThresholdSec}
    />
  );
});
