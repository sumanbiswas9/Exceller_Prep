"use client";

import { useMemo } from "react";
import { computeWeakTopicsRanked } from "@/lib/analytics";
import { useMounted } from "@/hooks/use-mounted";
import { useStreak } from "@/hooks/use-streak";
import { useProgressStore } from "@/store/progress-store";
import { Stat } from "@/components/ui/stat";

export function ReadinessSummary() {
  const mounted = useMounted();
  const history = useProgressStore((s) => s.history);
  const rawEvents = useProgressStore((s) => s.rawEvents);
  const { currentStreak, bestStreak } = useStreak();

  const avgScore = useMemo(() => {
    if (!mounted || history.length === 0) return null;
    const sum = history.reduce((acc, att) => acc + att.score, 0);
    return Math.round(sum / history.length);
  }, [history, mounted]);

  const weakTopic = useMemo(() => {
    if (!mounted) return null;
    return computeWeakTopicsRanked(rawEvents, 1)[0] ?? null;
  }, [mounted, rawEvents]);

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <Stat
        label="Attempts"
        value={mounted ? `${history.length}` : "0"}
        detail="Recorded sessions"
      />
      <Stat
        label="Average score"
        value={avgScore !== null ? `${avgScore}%` : "—"}
        detail={avgScore !== null ? "Across all attempts" : "No attempts yet"}
      />
      <Stat
        label="Streak"
        value={mounted ? `${currentStreak}d` : "0d"}
        detail={mounted ? `Best: ${bestStreak}d` : "Consecutive days"}
      />
      <Stat
        label="Weak topic"
        value={weakTopic ? `${weakTopic.accuracyPct}%` : "—"}
        detail={weakTopic ? weakTopic.topic : "Need 5+ items in a topic"}
      />
    </div>
  );
}
