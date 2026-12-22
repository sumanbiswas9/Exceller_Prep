import { McqRunner } from "@/components/assessment/mcq-runner";

export default function GrammarPage() {
  return (
    <McqRunner
      sectionId="english-grammar"
      backHref="/english"
      backLabel="English Hub"
      difficulty={3}
    />
  );
}
