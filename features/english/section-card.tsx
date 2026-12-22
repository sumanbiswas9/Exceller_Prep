"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { SECTIONS, type SectionId } from "@/lib/constants";
import { useMounted } from "@/hooks/use-mounted";
import { useProgressStore } from "@/store/progress-store";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EnglishSectionRowProps {
  sectionId: SectionId;
  onViewSolutions: (sectionId: SectionId) => void;
}

export function EnglishSectionCard({
  sectionId,
  onViewSolutions,
}: EnglishSectionRowProps) {
  const def = SECTIONS[sectionId];
  const mounted = useMounted();
  const progress = useProgressStore((s) => s.sections[sectionId]);

  const status = mounted ? progress?.status ?? "pending" : "pending";
  const completed = status === "completed";
  const bestScore = mounted ? progress?.bestScore ?? null : null;

  const badgeProps =
    status === "completed"
      ? { label: "Completed", variant: "success" as const }
      : status === "in_progress"
        ? { label: "In progress", variant: "warning" as const }
        : { label: "Pending", variant: "outline" as const };

  return (
    <div className="flex flex-col gap-3 border-b bg-card px-4 py-4 last:border-b-0 md:grid md:grid-cols-[minmax(0,1fr)_120px_96px_auto] md:items-center md:gap-4">
      <div className="min-w-0 space-y-1 text-left">
        <p className="text-sm font-semibold text-foreground">{def.title}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {def.itemCount} items · {def.durationMinutes} min · {def.subtitle}
        </p>
      </div>

      <div className="flex items-center gap-3 md:justify-start">
        <Badge variant={badgeProps.variant}>{badgeProps.label}</Badge>
        <span className="text-xs font-semibold tabular-nums text-foreground md:hidden">
          {bestScore !== null ? `${bestScore}%` : "Not attempted"}
        </span>
      </div>

      <div className="hidden text-left text-sm font-semibold tabular-nums text-foreground md:block">
        {bestScore !== null ? `${bestScore}%` : "—"}
      </div>

      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <Link
          href={def.href}
          className={cn(
            buttonVariants({ variant: "default", size: "default" }),
            "min-h-[44px] w-full md:w-auto"
          )}
        >
          {completed ? "Retake" : "Start section"}
        </Link>
        <div className="flex flex-col gap-1">
          <Button
            variant="outline"
            size="default"
            disabled={!completed}
            onClick={() => onViewSolutions(sectionId)}
            className="min-h-[44px] w-full gap-1.5 md:w-auto"
          >
            {!completed ? (
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
            <span>View solutions</span>
          </Button>
          {!completed ? (
            <span className="text-[11px] text-muted-foreground md:hidden">
              Complete this section to unlock solutions.
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
