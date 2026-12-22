export type ModuleId = "english" | "cognitive" | "ai-literacy" | "technical";

export type SectionId =
  | "english-situational"
  | "english-reading"
  | "english-listening"
  | "english-spoken"
  | "english-writing"
  | "english-grammar"
  | "cognitive-motion"
  | "cognitive-bubble"
  | "cognitive-deductive"
  | "ai-literacy-mcq"
  | "technical-mcq";

export type CognitiveModuleId = "motion" | "bubble" | "deductive";

export type DifficultyTier = 1 | 2 | 3 | 4 | 5;

export type ReadinessBand =
  | "Exceeds Benchmark"
  | "Meets Benchmark"
  | "Developing"
  | "Needs Practice";

export interface SectionDefinition {
  id: SectionId;
  moduleId: ModuleId;
  title: string;
  subtitle: string;
  href: string;
  itemCount: number;
  durationMinutes: number;
  usesAi: boolean;
  evaluationType: "mcq" | "psychometric" | "rubric";
}

export interface ModuleDefinition {
  id: ModuleId;
  code: string;
  title: string;
  description: string;
  href: string;
  sections: SectionId[];
}

export const MODULES: readonly ModuleDefinition[] = [
  {
    id: "english",
    code: "MOD-A",
    title: "English Communication",
    description:
      "Situational awareness, reading, listening, spoken delivery, business writing, and grammar.",
    href: "/english",
    sections: [
      "english-situational",
      "english-reading",
      "english-listening",
      "english-spoken",
      "english-writing",
      "english-grammar",
    ],
  },
  {
    id: "cognitive",
    code: "MOD-B",
    title: "Cognitive Assessment",
    description:
      "Hiring-grade psychometric tests measuring visual tracking, working memory span, and deductive logic.",
    href: "/cognitive",
    sections: [
      "cognitive-motion",
      "cognitive-bubble",
      "cognitive-deductive",
    ],
  },
  {
    id: "ai-literacy",
    code: "MOD-C",
    title: "AI Literacy",
    description:
      "Foundation models, prompt engineering, RAG, agentic workflows, and responsible AI evaluation.",
    href: "/ai-literacy",
    sections: ["ai-literacy-mcq"],
  },
  {
    id: "technical",
    code: "MOD-D",
    title: "Technical Assessment",
    description:
      "Programming logic, DSA complexity, OOP, DBMS/SQL, REST APIs, Git, cloud, and security.",
    href: "/technical",
    sections: ["technical-mcq"],
  },
] as const;

export const SECTIONS: Record<SectionId, SectionDefinition> = {
  "english-situational": {
    id: "english-situational",
    moduleId: "english",
    title: "Situational Awareness",
    subtitle: "Workplace emails, escalation judgment, and tone calibration.",
    href: "/english/situational",
    itemCount: 6,
    durationMinutes: 12,
    usesAi: true,
    evaluationType: "mcq",
  },
  "english-reading": {
    id: "english-reading",
    moduleId: "english",
    title: "Reading Paragraph",
    subtitle: "Analytical comprehension of enterprise-grade passages.",
    href: "/english/reading",
    itemCount: 4,
    durationMinutes: 10,
    usesAi: true,
    evaluationType: "mcq",
  },
  "english-listening": {
    id: "english-listening",
    moduleId: "english",
    title: "Listening Comprehension",
    subtitle: "Spoken briefings via SpeechSynthesis with strict replay cap.",
    href: "/english/listening",
    itemCount: 4,
    durationMinutes: 10,
    usesAi: true,
    evaluationType: "mcq",
  },
  "english-spoken": {
    id: "english-spoken",
    moduleId: "english",
    title: "Spoken Topics",
    subtitle: "60s prep, 90s response evaluated on fluency, grammar & structure.",
    href: "/english/spoken",
    itemCount: 2,
    durationMinutes: 6,
    usesAi: true,
    evaluationType: "rubric",
  },
  "english-writing": {
    id: "english-writing",
    moduleId: "english",
    title: "Business Writing",
    subtitle: "Structured client and stakeholder written tasks with rubric review.",
    href: "/english/writing",
    itemCount: 2,
    durationMinutes: 30,
    usesAi: true,
    evaluationType: "rubric",
  },
  "english-grammar": {
    id: "english-grammar",
    moduleId: "english",
    title: "Grammar & Sentence Correction",
    subtitle: "Syntax, agreement, modifiers, and concise phrasing MCQs.",
    href: "/english/grammar",
    itemCount: 10,
    durationMinutes: 10,
    usesAi: true,
    evaluationType: "mcq",
  },
  "cognitive-motion": {
    id: "cognitive-motion",
    moduleId: "cognitive",
    title: "Motion Challenge",
    subtitle: "Slide blocking obstacles to route the ball into the hole in minimum moves.",
    href: "/cognitive/motion",
    itemCount: 5,
    durationMinutes: 6,
    usesAi: false,
    evaluationType: "psychometric",
  },
  "cognitive-bubble": {
    id: "cognitive-bubble",
    moduleId: "cognitive",
    title: "Bubble Memory Span",
    subtitle: "Spatial-sequential working memory capacity under time pressure.",
    href: "/cognitive/bubble",
    itemCount: 5,
    durationMinutes: 6,
    usesAi: false,
    evaluationType: "psychometric",
  },
  "cognitive-deductive": {
    id: "cognitive-deductive",
    moduleId: "cognitive",
    title: "Deductive Reasoning",
    subtitle: "Syllogisms, constraint ordering, and statement-conclusion puzzles.",
    href: "/cognitive/deductive",
    itemCount: 8,
    durationMinutes: 12,
    usesAi: true,
    evaluationType: "mcq",
  },
  "ai-literacy-mcq": {
    id: "ai-literacy-mcq",
    moduleId: "ai-literacy",
    title: "AI Literacy Assessment",
    subtitle: "20 MCQs spanning GenAI, prompting, RAG, agents & responsible AI.",
    href: "/ai-literacy",
    itemCount: 20,
    durationMinutes: 20,
    usesAi: true,
    evaluationType: "mcq",
  },
  "technical-mcq": {
    id: "technical-mcq",
    moduleId: "technical",
    title: "Technical Assessment",
    subtitle: "20 MCQs spanning logic, DSA, OOP/DBMS/SQL, REST, Git & cloud.",
    href: "/technical",
    itemCount: 20,
    durationMinutes: 25,
    usesAi: true,
    evaluationType: "mcq",
  },
};

export const AI_LITERACY_TOPICS = [
  "AI Foundations & Generative AI",
  "Prompt Engineering & AI Productivity",
  "Advanced AI Systems",
  "Responsible AI & Evaluation",
] as const;

export const TECHNICAL_TOPICS = [
  "Programming Logic & Problem Solving",
  "DSA & Complexity",
  "Software Engineering Fundamentals",
  "Modern Engineering Awareness",
] as const;

export const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const STORE_SCHEMA_VERSION = 3;
export const ADAPTIVE_BASE_RATING = 1000;
export const ADAPTIVE_WINDOW_SIZE = 5;
export const MAX_LISTENING_REPLAYS_DEFAULT = 2;
export const SPOKEN_PREP_SECONDS = 60;
export const SPOKEN_RECORD_SECONDS = 90;
