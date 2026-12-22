"use client";

import { useCallback } from "react";
import { McqRunner, type ExtendedMcqItem } from "@/components/assessment/mcq-runner";

export function ReadingAssessment() {
  const mapItem = useCallback((raw: Record<string, unknown>): ExtendedMcqItem => {
    return {
      id: String(raw.id ?? ""),
      topic: String(raw.topic ?? "Reading Comprehension"),
      question: String(raw.question ?? ""),
      options: Array.isArray(raw.options) ? raw.options.map(String) : [],
      correctIndex: Number(raw.correctIndex ?? 0),
      explanation: String(raw.explanation ?? ""),
      contextHeading: "Passage",
      contextBody: String(raw.passage ?? ""),
    };
  }, []);

  return (
    <McqRunner
      sectionId="english-reading"
      backHref="/english"
      backLabel="English Hub"
      difficulty={3}
      mapItem={mapItem}
    />
  );
}
