import { z } from "zod";

export const difficultyTierSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const mcqItemSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(5).max(1200),
  format: z.string().optional(),
  codeSnippet: z.string().optional(),
  codeLanguage: z.string().optional(),
});

export const readingPassageItemSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  passageTitle: z.string().optional(),
  passage: z.string().min(80),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(5).max(480),
});

export const situationalItemSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  taskType: z.enum(["best-reply", "tone-id", "fix-email"]),
  scenario: z.string().min(30),
  emailDraft: z.string().optional(),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(5).max(480),
  modelAnswer: z.string().min(10).max(800),
});

export const listeningItemSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  title: z.string().min(3),
  transcript: z.string().min(60),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(5).max(480),
});

export const spokenTopicSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["decision", "describe"]).optional(),
  competency: z.string().optional(),
  title: z.string().min(4),
  prompt: z.string().min(20),
  evaluationTips: z.array(z.string().min(3)).min(2).max(4),
  suggestedStructure: z.array(z.string().min(3)).min(2).max(6).optional(),
  modelResponse: z.string().min(30).max(1600).optional(),
});

export const businessWritingTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(4),
  format: z.enum(["email", "report", "client-response"]),
  competency: z.string().optional(),
  scenario: z.string().min(40),
  requirements: z.array(z.string().min(4)).min(2).max(5),
  recommendedWordMin: z.number().int().min(60).max(300),
  recommendedWordMax: z.number().int().min(120).max(500),
  modelSample: z.string().min(60),
  commonMistakes: z.array(z.string().min(4)).min(2).max(5).optional(),
});

export const speakingEvaluationSchema = z.object({
  overallScore: z.number().min(0).max(100),
  dimensions: z.object({
    fluency: z.number().min(0).max(100),
    grammar: z.number().min(0).max(100),
    vocabulary: z.number().min(0).max(100),
    relevance: z.number().min(0).max(100),
    structure: z.number().min(0).max(100),
  }),
  strengths: z.array(z.string().min(3)).min(1).max(4),
  improvements: z.array(z.string().min(3)).min(1).max(4),
  summaryFeedback: z.string().min(10).max(500),
  refinedSample: z.string().min(20).max(1200),
});

export const writingEvaluationSchema = z.object({
  overallScore: z.number().min(0).max(100),
  dimensions: z.object({
    clarity: z.number().min(0).max(100),
    tone: z.number().min(0).max(100),
    grammar: z.number().min(0).max(100),
    structure: z.number().min(0).max(100),
    professionalism: z.number().min(0).max(100),
  }),
  strengths: z.array(z.string().min(3)).min(1).max(4),
  improvements: z.array(z.string().min(3)).min(1).max(4),
  summaryFeedback: z.string().min(10).max(500),
  improvedSample: z.string().min(30).max(1600),
});

export const generatableSectionSchema = z.enum([
  "english-grammar",
  "english-situational",
  "english-reading",
  "english-listening",
  "english-spoken",
  "english-writing",
  "cognitive-deductive",
  "ai-literacy-mcq",
  "technical-mcq",
]);

export const generateRequestSchema = z.object({
  sectionId: generatableSectionSchema,
  difficulty: difficultyTierSchema.default(3),
  topicFocus: z.string().max(100).optional(),
  excludeIds: z.array(z.string()).max(60).optional(),
});

export const evaluateRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("speaking"),
    topicTitle: z.string().min(2).max(200),
    prompt: z.string().min(10).max(1000),
    transcript: z.string().min(10).max(4000),
    durationSeconds: z.number().min(1).max(180),
  }),
  z.object({
    mode: z.literal("writing"),
    taskTitle: z.string().min(2).max(200),
    scenario: z.string().min(10).max(1500),
    responseText: z.string().min(15).max(5000),
  }),
]);

export const mcqSetResponseSchema = z.object({
  items: z.array(mcqItemSchema).min(1).max(25),
});

export const readingSetResponseSchema = z.object({
  items: z.array(readingPassageItemSchema).min(1).max(8),
});

export const situationalSetResponseSchema = z.object({
  items: z.array(situationalItemSchema).min(1).max(10),
});

export const listeningSetResponseSchema = z.object({
  items: z.array(listeningItemSchema).min(1).max(8),
});

export const spokenSetResponseSchema = z.object({
  items: z.array(spokenTopicSchema).min(1).max(5),
});

export const writingSetResponseSchema = z.object({
  items: z.array(businessWritingTaskSchema).min(1).max(5),
});

export type McqItem = z.infer<typeof mcqItemSchema>;
export type ReadingPassageItem = z.infer<typeof readingPassageItemSchema>;
export type SituationalItem = z.infer<typeof situationalItemSchema>;
export type ListeningItem = z.infer<typeof listeningItemSchema>;
export type SpokenTopicItem = z.infer<typeof spokenTopicSchema>;
export type BusinessWritingTask = z.infer<typeof businessWritingTaskSchema>;
export type SpeakingEvaluation = z.infer<typeof speakingEvaluationSchema>;
export type WritingEvaluation = z.infer<typeof writingEvaluationSchema>;
export type GeneratableSectionId = z.infer<typeof generatableSectionSchema>;
export type GenerateRequest = z.infer<typeof generateRequestSchema>;
export type EvaluateRequest = z.infer<typeof evaluateRequestSchema>;
