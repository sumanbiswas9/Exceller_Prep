"use client";

import { useCallback } from "react";
import { McqRunner, type ExtendedMcqItem } from "@/components/assessment/mcq-runner";

function formatTaskType(taskType: unknown): string {
  if (taskType === "tone-id") return "Tone Identification";
  if (taskType === "fix-email") return "Email Revision";
  return "Best Reply";
}

export function SituationalAssessment() {
  const mapItem = useCallback((raw: Record<string, unknown>): ExtendedMcqItem => {
    const scenario = String(raw.scenario ?? "");
    const emailDraft =
      typeof raw.emailDraft === "string" && raw.emailDraft.trim().length > 0
        ? `\n\nDraft Email:\n"${raw.emailDraft.trim()}"`
        : "";

    return {
      id: String(raw.id ?? ""),
      topic: `${formatTaskType(raw.taskType)} · ${String(raw.topic ?? "Workplace")}`,
      question: String(raw.question ?? ""),
      options: Array.isArray(raw.options) ? raw.options.map(String) : [],
      correctIndex: Number(raw.correctIndex ?? 0),
      explanation: String(raw.explanation ?? ""),
      contextHeading: "Workplace Scenario",
      contextBody: `${scenario}${emailDraft}`,
      modelAnswer:
        typeof raw.modelAnswer === "string" ? raw.modelAnswer : undefined,
    };
  }, []);

  return (
    <McqRunner
      sectionId="english-situational"
      backHref="/english"
      backLabel="English Hub"
      difficulty={3}
      mapItem={mapItem}
    />
  );
}
