"use client";

import { useCallback } from "react";
import { getRecommendedTier } from "@/lib/adaptive";
import type { McqScoreResult } from "@/lib/scoring";
import { useProgressStore } from "@/store/progress-store";
import { McqRunner } from "@/components/assessment/mcq-runner";

export function DeductiveAssessment() {
  const adaptive = useProgressStore((s) => s.adaptive);
  const recordCognitiveRound = useProgressStore((s) => s.recordCognitiveRound);
  const tier = getRecommendedTier(adaptive, "deductive");

  const handleComplete = useCallback(
    (result: McqScoreResult) => {
      recordCognitiveRound({
        moduleId: "deductive",
        tierAtRound: tier,
        performanceScore: result.accuracyPct / 100,
        accuracyPct: result.accuracyPct,
        meanReactionMs: Math.round(result.avgSecondsPerItem * 1000),
        falsePositiveRate:
          result.total > 0 ? Math.round((result.wrong / result.total) * 100) : 0,
      });
    },
    [recordCognitiveRound, tier]
  );

  return (
    <McqRunner
      sectionId="cognitive-deductive"
      backHref="/cognitive"
      backLabel="Cognitive Hub"
      difficulty={tier}
      onAttemptComplete={handleComplete}
    />
  );
}
