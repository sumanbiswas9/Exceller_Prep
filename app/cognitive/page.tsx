"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { SECTIONS, type SectionId } from "@/lib/constants";
import { useMounted } from "@/hooks/use-mounted";
import { useProgressStore } from "@/store/progress-store";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const CognitiveSkillGraph = dynamic(
  () => import("@/features/cognitive/skill-graph").then((m) => m.CognitiveSkillGraph),
  { ssr: false, loading: () => <Skeleton className="h-64 w-full" /> }
);

const COGNITIVE_IDS: SectionId[] = [
  "cognitive-motion",
  "cognitive-bubble",
  "cognitive-deductive",
];

export default function CognitiveHubPage() {
  const mounted = useMounted();
  const sections = useProgressStore((s) => s.sections);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Module B"
        title="Cognitive Assessment"
        description="Motion Challenge and Bubble Memory run locally with deterministic seeds and no AI scoring."
      />

      <div className="overflow-hidden rounded-[8px] border bg-card">
        <div className="hidden border-b bg-muted/40 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_120px_96px_160px] md:gap-4">
          <span>Section</span>
          <span>Status</span>
          <span>Best score</span>
          <span>Action</span>
        </div>

        {COGNITIVE_IDS.map((id) => {
          const def = SECTIONS[id];
          const prog = mounted ? sections[id] : undefined;
          const status = prog?.status ?? "pending";
          const completed = status === "completed";
          const statusLabel =
            completed ? "Completed" : status === "in_progress" ? "In progress" : "Pending";
          const statusVariant =
            completed
              ? ("success" as const)
              : status === "in_progress"
                ? ("warning" as const)
                : ("outline" as const);

          return (
            <div
              key={id}
              className="flex flex-col gap-2 border-b bg-card px-4 py-3 last:border-b-0 md:grid md:grid-cols-[minmax(0,1fr)_120px_96px_160px] md:items-center md:gap-4"
            >
              <div className="min-w-0 space-y-1 text-left">
                <p className="text-sm font-semibold text-foreground">{def.title}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {def.itemCount} {id === "cognitive-deductive" ? "items" : "rounds"} ·{" "}
                  {def.durationMinutes} min · {def.subtitle}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Badge variant={statusVariant}>{statusLabel}</Badge>
                <span className="text-xs font-semibold tabular-nums md:hidden">
                  {prog?.bestScore !== null && prog?.bestScore !== undefined
                    ? `${prog.bestScore}%`
                    : "Not attempted"}
                </span>
              </div>

              <div className="hidden text-sm font-semibold tabular-nums md:block">
                {prog?.bestScore !== null && prog?.bestScore !== undefined
                  ? `${prog.bestScore}%`
                  : "—"}
              </div>

              <Link
                href={def.href}
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "min-h-[44px] w-full md:w-auto"
                )}
              >
                {completed ? "Retake" : "Start section"}
              </Link>
            </div>
          );
        })}
      </div>

      <CognitiveSkillGraph />
    </div>
  );
}
