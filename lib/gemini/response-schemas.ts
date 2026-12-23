import { Type, type Schema } from "@google/genai";

const mcqItemResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    topic: { type: Type.STRING },
    question: { type: Type.STRING },
    options: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      minItems: "4",
      maxItems: "4",
    },
    correctIndex: { type: Type.INTEGER },
    explanation: { type: Type.STRING },
    format: { type: Type.STRING },
    codeSnippet: { type: Type.STRING },
    codeLanguage: { type: Type.STRING },
  },
  required: ["id", "topic", "question", "options", "correctIndex", "explanation"],
};

export const mcqSetGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: mcqItemResponseSchema,
    },
  },
  required: ["items"],
};

export const readingSetGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          topic: { type: Type.STRING },
          passageTitle: { type: Type.STRING },
          passage: { type: Type.STRING },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            minItems: "4",
            maxItems: "4",
          },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
        },
        required: [
          "id",
          "topic",
          "passage",
          "question",
          "options",
          "correctIndex",
          "explanation",
        ],
      },
    },
  },
  required: ["items"],
};

export const situationalSetGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          topic: { type: Type.STRING },
          taskType: {
            type: Type.STRING,
            enum: ["best-reply", "tone-id", "fix-email"],
          },
          scenario: { type: Type.STRING },
          emailDraft: { type: Type.STRING },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            minItems: "4",
            maxItems: "4",
          },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          modelAnswer: { type: Type.STRING },
        },
        required: [
          "id",
          "topic",
          "taskType",
          "scenario",
          "question",
          "options",
          "correctIndex",
          "explanation",
          "modelAnswer",
        ],
      },
    },
  },
  required: ["items"],
};

export const listeningSetGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          topic: { type: Type.STRING },
          title: { type: Type.STRING },
          transcript: { type: Type.STRING },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            minItems: "4",
            maxItems: "4",
          },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
        },
        required: [
          "id",
          "topic",
          "title",
          "transcript",
          "question",
          "options",
          "correctIndex",
          "explanation",
        ],
      },
    },
  },
  required: ["items"],
};

export const spokenSetGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          type: { type: Type.STRING, enum: ["decision", "describe"] },
          competency: { type: Type.STRING },
          title: { type: Type.STRING },
          prompt: { type: Type.STRING },
          evaluationTips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestedStructure: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          modelResponse: { type: Type.STRING },
        },
        required: ["id", "title", "prompt", "evaluationTips"],
      },
    },
  },
  required: ["items"],
};

export const writingSetGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          format: {
            type: Type.STRING,
            enum: ["email", "report", "client-response"],
          },
          competency: { type: Type.STRING },
          scenario: { type: Type.STRING },
          requirements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedWordMin: { type: Type.INTEGER },
          recommendedWordMax: { type: Type.INTEGER },
          modelSample: { type: Type.STRING },
          commonMistakes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          "id",
          "title",
          "format",
          "scenario",
          "requirements",
          "recommendedWordMin",
          "recommendedWordMax",
          "modelSample",
        ],
      },
    },
  },
  required: ["items"],
};

export const speakingEvalGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.NUMBER },
    dimensions: {
      type: Type.OBJECT,
      properties: {
        fluency: { type: Type.NUMBER },
        grammar: { type: Type.NUMBER },
        vocabulary: { type: Type.NUMBER },
        relevance: { type: Type.NUMBER },
        structure: { type: Type.NUMBER },
      },
      required: ["fluency", "grammar", "vocabulary", "relevance", "structure"],
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
    summaryFeedback: { type: Type.STRING },
    refinedSample: { type: Type.STRING },
  },
  required: [
    "overallScore",
    "dimensions",
    "strengths",
    "improvements",
    "summaryFeedback",
    "refinedSample",
  ],
};

export const writingEvalGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.NUMBER },
    dimensions: {
      type: Type.OBJECT,
      properties: {
        clarity: { type: Type.NUMBER },
        tone: { type: Type.NUMBER },
        grammar: { type: Type.NUMBER },
        structure: { type: Type.NUMBER },
        professionalism: { type: Type.NUMBER },
      },
      required: ["clarity", "tone", "grammar", "structure", "professionalism"],
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
    summaryFeedback: { type: Type.STRING },
    improvedSample: { type: Type.STRING },
  },
  required: [
    "overallScore",
    "dimensions",
    "strengths",
    "improvements",
    "summaryFeedback",
    "improvedSample",
  ],
};
