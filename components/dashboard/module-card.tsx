"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { type ModuleDefinition } from "@/lib/constants";
import { useMounted } from "@/hooks/use-mounted";
import { useProgressStore } from "@/store/progress-store";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface ModuleCardProps {
  moduleDef: ModuleDefinition;
}

export function ModuleCard({ moduleDef }: ModuleCardProps) {
  const mounted = useMounted();
  const sectionsMap = useProgressStore((s) => s.sections);

  const totalSections = moduleDef.sections.length;
  const completedCount = mounted
    ? moduleDef.sections.filter((id) => sectionsMap[id]?.status === "completed")
        .length
    : 0;
  const inProgressCount = mounted
    ? moduleDef.sections.filter((id) => sectionsMap[id]?.status === "in_progress")
        .length
    : 0;

  const pct = totalSections > 0 ? Math.round((completedCount / totalSections) * 100) : 0;

  const statusBadge =
    completedCount === totalSections && totalSections > 0
      ? { label: "Completed", variant: "success" as const }
      : completedCount > 0 || inProgressCount > 0
        ? { label: "In progress", variant: "warning" as const }
        : { label: "Pending", variant: "outline" as const };

  return (
    <Card className="flex h-full flex-col transition-colors hover:border-primary/40">
      <CardHeader className="space-y-1.5 p-4 pb-2 text-left">
        <div className="flex items-center justify-between gap-2">
          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {completedCount}/{totalSections} done
          </span>
        </div>
        <CardTitle className="text-base">{moduleDef.title}</CardTitle>
        <CardDescription className="line-clamp-2 text-xs">
          {moduleDef.description}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-1 p-4 py-2">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
          <span>Progress</span>
          <span>{pct}%</span>
        </div>
        <Progress value={pct} label={`${moduleDef.title} progress`} />
      </CardContent>

      <CardFooter className="p-4 pt-2">
        <Link
          href={moduleDef.href}
          className={cn(
            buttonVariants({ variant: "default", size: "default" }),
            "w-full gap-2"
          )}
        >
          <span>{completedCount > 0 && completedCount < totalSections ? "Continue" : "Open"}</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </CardFooter>
    </Card>
  );
}
