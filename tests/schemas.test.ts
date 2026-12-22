import { describe, expect, it } from "vitest";
import {
  generateRequestSchema,
  mcqItemSchema,
  speakingEvaluationSchema,
  writingEvaluationSchema,
} from "@/lib/schemas";
import { FALLBACK_TECHNICAL } from "@/lib/generators/fallback-bank";

describe("Zod Schemas", () => {
  it("validates offline technical fallback MCQ items", () => {
    for (const item of FALLBACK_TECHNICAL) {
      const parsed = mcqItemSchema.safeParse(item);
      expect(parsed.success).toBe(true);
    }
  });

  it("rejects MCQs without exactly 4 options or invalid correctIndex", () => {
    const invalid = mcqItemSchema.safeParse({
      id: "x1",
      topic: "DSA",
      question: "Invalid question example",
      options: ["A", "B", "C"],
      correctIndex: 4,
      explanation: "Invalid explanation.",
    });
    expect(invalid.success).toBe(false);
  });

  it("validates generate API requests with defaults", () => {
    const parsed = generateRequestSchema.safeParse({
      sectionId: "ai-literacy-mcq",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.difficulty).toBe(3);
    }
  });

  it("validates speaking and writing evaluation payloads", () => {
    const sp = speakingEvaluationSchema.safeParse({
      overallScore: 78,
      dimensions: {
        fluency: 76,
        grammar: 80,
        vocabulary: 75,
        relevance: 82,
        structure: 77,
      },
      strengths: ["Clear structure"],
      improvements: ["Reduce filler pauses"],
      summaryFeedback: "Solid delivery addressing the core scenario.",
      refinedSample: "A clear refined response demonstrating executive brevity.",
    });
    expect(sp.success).toBe(true);

    const wr = writingEvaluationSchema.safeParse({
      overallScore: 81,
      dimensions: {
        clarity: 84,
        tone: 82,
        grammar: 80,
        structure: 79,
        professionalism: 80,
      },
      strengths: ["Action-oriented opening"],
      improvements: ["Tighten closing sentence"],
      summaryFeedback: "Professional tone suitable for client stakeholders.",
      improvedSample: "Subject: Update\n\nThank you for your patience. The revised timeline is confirmed for Friday.",
    });
    expect(wr.success).toBe(true);
  });
});
