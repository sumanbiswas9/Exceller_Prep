"use client";

import { useMemo, useState } from "react";
import { Check, Minus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./code-block";

export interface SolutionReviewItem {
  id: string;
  topic: string;
  contextHeading?: string;
  contextBody?: string;
  codeSnippet?: string;
  codeLanguage?: string;
  question: string;
  options: string[];
  correctIndex: number;
  selectedIndex?: number;
  flagged?: boolean;
  explanation: string;
  modelAnswer?: string;
}

type FilterKey = "all" | "wrong" | "skipped" | "flagged";

interface SolutionsDrawerProps {
  title?: string;
  items: SolutionReviewItem[];
}

export function SolutionsDrawer({
  title = "Review answers",
  items,
}: SolutionsDrawerProps) {
  const [filter, setFilter] = useState<FilterKey>("all");

  const counts = useMemo(() => {
    let wrong = 0;
    let skipped = 0;
    let flagged = 0;
    for (const item of items) {
      const isSkipped = item.selectedIndex === undefined || item.selectedIndex < 0;
      if (isSkipped) skipped += 1;
      else if (item.selectedIndex !== item.correctIndex) wrong += 1;
      if (item.flagged) flagged += 1;
    }
    return { all: items.length, wrong, skipped, flagged };
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const isSkipped = item.selectedIndex === undefined || item.selectedIndex < 0;
      if (filter === "wrong") return !isSkipped && item.selectedIndex !== item.correctIndex;
      if (filter === "skipped") return isSkipped;
      if (filter === "flagged") return Boolean(item.flagged);
      return true;
    });
  }, [filter, items]);

  const chips: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "wrong", label: "Wrong", count: counts.wrong },
    { key: "skipped", label: "Skipped", count: counts.skipped },
    { key: "flagged", label: "Flagged", count: counts.flagged },
  ];

  return (
    <div className="space-y-4">
      {/* Sticky filter bar */}
      <div className="sticky top-14 z-10 -mx-4 border-y bg-background/95 px-4 py-2.5 backdrop-blur md:mx-0 md:rounded-[8px] md:border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter solutions">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={cn(
                  "min-h-[36px] rounded-full border px-3 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filter === chip.key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-accent"
                )}
              >
                {chip.label} ({chip.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[8px] border bg-card p-6 text-left text-sm text-muted-foreground">
          No questions match the selected filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const origIndex = items.findIndex((x) => x.id === item.id);
            const isUnanswered =
              item.selectedIndex === undefined || item.selectedIndex < 0;
            const isCorrect =
              !isUnanswered && item.selectedIndex === item.correctIndex;
            const correctText = item.options[item.correctIndex] ?? "—";
            const userText = isUnanswered
              ? "Skipped — no answer selected"
              : item.options[item.selectedIndex ?? -1] ?? "—";

            return (
              <Card key={item.id}>
                <CardHeader className="pb-3 text-left">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                        Question {origIndex + 1}
                      </span>
                      <Badge variant="outline">{item.topic}</Badge>
                    </div>
                    {isCorrect ? (
                      <Badge variant="success" className="gap-1">
                        <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                        Correct
                      </Badge>
                    ) : isUnanswered ? (
                      <Badge variant="secondary" className="gap-1">
                        <Minus className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                        Skipped
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="gap-1">
                        <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                        Wrong
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="mt-2 fluid-stem font-medium">
                    {item.question}
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-3 text-left text-xs">
                  {item.contextBody ? (
                    <div className="rounded-[8px] border bg-muted/30 p-3 leading-relaxed text-muted-foreground">
                      {item.contextHeading ? (
                        <p className="mb-1 text-[11px] font-semibold text-foreground">
                          {item.contextHeading}
                        </p>
                      ) : null}
                      <p className="whitespace-pre-wrap">{item.contextBody}</p>
                    </div>
                  ) : null}

                  {item.codeSnippet ? (
                    <CodeBlock
                      code={item.codeSnippet}
                      language={item.codeLanguage}
                    />
                  ) : null}

                  <div className="grid gap-3 md:grid-cols-2">
                    <div
                      className={cn(
                        "rounded-[8px] border p-3",
                        isCorrect
                          ? "border-success/35 bg-success/5"
                          : isUnanswered
                            ? "bg-muted/30"
                            : "border-destructive/35 bg-destructive/5"
                      )}
                    >
                      <p className="text-[11px] font-semibold text-muted-foreground">
                        Your answer
                      </p>
                      <p className="mt-1 text-sm text-foreground">{userText}</p>
                    </div>
                    <div className="rounded-[8px] border border-success/35 bg-success/5 p-3">
                      <p className="text-[11px] font-semibold text-success">
                        Correct answer
                      </p>
                      <p className="mt-1 text-sm text-foreground">{correctText}</p>
                    </div>
                  </div>

                  <div className="rounded-[8px] border bg-muted/25 p-3">
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      Explanation
                    </p>
                    <p className="mt-1 text-sm text-foreground leading-relaxed">
                      {item.explanation}
                    </p>
                  </div>

                  {item.modelAnswer ? (
                    <div className="rounded-[8px] border border-primary/25 bg-primary/5 p-3">
                      <p className="text-[11px] font-semibold text-primary">
                        Model answer
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-foreground leading-relaxed">
                        {item.modelAnswer}
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
