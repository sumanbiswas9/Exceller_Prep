import Link from "next/link";
import { Bug, Code2, Sparkles } from "lucide-react";
import { CODING_CONFIG } from "@/lib/coding/config";
import { getProblemIndex } from "@/lib/coding/loader";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { CodingHubTabs } from "@/features/coding/coding-hub-tabs";
import { cn } from "@/lib/utils";

export default function CodingHubPage() {
  const index = getProblemIndex();
  const executableCount = index.filter((p) => p.executable).length;

  const modes = [
    {
      title: "Problem Solving (No AI)",
      meta: `${CODING_CONFIG.problemSolving.durationMinutes} min · ${CODING_CONFIG.problemSolving.problemCount} problems`,
      desc: "Manual DSA coding from scratch (default 1 Easy + 1 Medium). Optional Practice hints.",
      href: "/coding/problem-solving",
      icon: Code2,
      status: "Ready",
    },
    {
      title: "Debugging Assessment (Round 3)",
      meta: `${CODING_CONFIG.debugging.durationMinutes} min · 1 problem · ${CODING_CONFIG.debugging.marks} marks`,
      desc: "Find and fix AI-injected or authored defects across 6 bug families. Exam (no AI) or Learn mode.",
      href: "/coding/debugging",
      icon: Bug,
      status: "Ready",
    },
    {
      title: "AI-Assisted Coding (Round 4)",
      meta: `${CODING_CONFIG.aiAssisted.durationMinutes} min · ${CODING_CONFIG.aiAssisted.sharedTokenBudget} tokens · ${CODING_CONFIG.aiAssisted.marks} marks`,
      desc: "Single-prompt AI workspace with a 2,000-token budget, live prompt-quality meter, and rubric scoring.",
      href: "/coding/ai-assisted",
      icon: Sparkles,
      status: "Ready",
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Coding Rounds"
        title="Coding Practice & Screening"
        description={`${executableCount} verified executable problems ready for timed rounds, plus ${index.length - executableCount} reference catalog topics from CampusMonk.`}
      />

      <div className="grid gap-3 md:grid-cols-3">
        {modes.map((m) => {
          const Icon = m.icon;
          const isReady = m.status === "Ready";
          return (
            <Card key={m.href} className="flex flex-col">
              <CardHeader className="space-y-1.5 p-4 pb-2 text-left">
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border bg-muted/40 text-primary">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <Badge variant={isReady ? "success" : "outline"}>{m.status}</Badge>
                </div>
                <CardTitle className="text-base">{m.title}</CardTitle>
                <p className="text-xs font-medium tabular-nums text-muted-foreground">{m.meta}</p>
                <CardDescription className="line-clamp-2 text-xs">{m.desc}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1 p-0" />
              <CardFooter className="p-4 pt-2">
                <Link
                  href={m.href}
                  className={cn(
                    buttonVariants({ variant: isReady ? "default" : "outline", size: "default" }),
                    "w-full"
                  )}
                >
                  {isReady ? "Open round" : "Preview route"}
                </Link>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      <CodingHubTabs items={index} />
    </div>
  );
}
