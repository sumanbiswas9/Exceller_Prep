import { TECHNICAL_TOPICS } from "@/lib/constants";
import { McqRunner } from "@/components/assessment/mcq-runner";

export default function TechnicalAssessmentPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {TECHNICAL_TOPICS.map((topic) => (
          <span
            key={topic}
            className="rounded-md border bg-muted/30 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
          >
            {topic}
          </span>
        ))}
      </div>
      <McqRunner
        sectionId="technical-mcq"
        backHref="/"
        backLabel="Dashboard"
        difficulty={3}
      />
    </div>
  );
}
