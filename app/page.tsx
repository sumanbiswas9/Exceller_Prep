import Link from "next/link";
import { Bug, Code2, Sparkles } from "lucide-react";
import { MODULES } from "@/lib/constants";
import { CODING_CONFIG } from "@/lib/coding/config";
import { ContinueStrip } from "@/components/dashboard/continue-strip";
import { ModuleCard } from "@/components/dashboard/module-card";
import { ReadinessSummary } from "@/components/dashboard/readiness-summary";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";

const CODING_LINKS = [
  {
    title: "Problem Solving (No AI)",
    meta: `${CODING_CONFIG.problemSolving.durationMinutes} min · ${CODING_CONFIG.problemSolving.problemCount} problems`,
    href: "/coding/problem-solving",
    icon: Code2,
  },
  {
    title: "Debugging (Round 3)",
    meta: `${CODING_CONFIG.debugging.durationMinutes} min · 1 problem · ${CODING_CONFIG.debugging.marks} marks`,
    href: "/coding/debugging",
    icon: Bug,
  },
  {
    title: "AI-Assisted (Round 4)",
    meta: `${CODING_CONFIG.aiAssisted.durationMinutes} min · ${CODING_CONFIG.aiAssisted.sharedTokenBudget} tokens · ${CODING_CONFIG.aiAssisted.marks} marks`,
    href: "/coding/ai-assisted",
    icon: Sparkles,
  },
] as const;

export default function DashboardPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        description="Track practice across English Communication, Cognitive Assessment, AI Literacy, Technical Assessment, and Coding Rounds."
        actions={
          <Link href="/history" className={buttonVariants({ variant: "outline" })}>
            View progress
          </Link>
        }
      />

      <ContinueStrip />
      <ReadinessSummary />

      <section aria-labelledby="modules-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 id="modules-heading" className="text-sm font-semibold text-foreground">
            Modules
          </h2>
          <span className="text-xs text-muted-foreground">4 core domains</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {MODULES.map((mod) => (
            <ModuleCard key={mod.id} moduleDef={mod} />
          ))}
        </div>
      </section>

      <section aria-labelledby="coding-rounds-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 id="coding-rounds-heading" className="text-sm font-semibold text-foreground">
            Coding rounds
          </h2>
          <Link href="/coding" className="text-xs font-medium text-primary hover:underline">
            Open Coding Hub
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {CODING_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 rounded-[8px] border bg-card p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border bg-muted/40 text-primary">
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="truncate text-xs tabular-nums text-muted-foreground">{item.meta}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
