"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SECTIONS, type SectionId } from "@/lib/constants";
import { useMounted } from "@/hooks/use-mounted";
import { useProgressStore } from "@/store/progress-store";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SECTION_IDS = Object.keys(SECTIONS) as SectionId[];

export function ContinueStrip() {
  const mounted = useMounted();
  const sections = useProgressStore((s) => s.sections);

  if (!mounted) return null;

  const unfinishedId = SECTION_IDS.find(
    (id) => sections[id]?.status === "in_progress"
  );
  if (!unfinishedId) return null;

  const def = SECTIONS[unfinishedId];

  return (
    <div className="flex flex-col justify-between gap-3 rounded-[8px] border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 text-left">
        <p className="text-xs font-medium text-primary">Continue where you left off</p>
        <p className="truncate text-sm font-semibold text-foreground">{def.title}</p>
      </div>
      <Link
        href={def.href}
        className={cn(buttonVariants({ variant: "default", size: "default" }), "min-h-[44px] w-full gap-1.5 sm:w-auto")}
      >
        <span>Resume</span>
        <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </div>
  );
}
