"use client";

import { useEffect } from "react";
import { Clock, Keyboard, Layers, Lightbulb, MousePointer, Smartphone, Target } from "lucide-react";
import type { SectionId } from "@/lib/constants";
import { useSettingsStore } from "@/store/settings-store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface InstructionStep {
  title: string;
  detail: string;
}

export interface InstructionScreenProps {
  sectionId: SectionId;
  title: string;
  summary: string;
  durationLabel: string;
  steps: InstructionStep[];
  controls: {
    mouse: string;
    touch: string;
    keyboard: string;
  };
  scoringRules: string;
  measuredMetrics: string[];
  tips: [string, string, string];
  startLabel: string;
  onStart: () => void;
  practiceLabel?: string;
  onStartPractice?: () => void;
  demoSlot?: React.ReactNode;
  allowSkip?: boolean;
  onClose?: () => void;
  children?: React.ReactNode;
}

export function InstructionScreen({
  sectionId,
  title,
  summary,
  durationLabel,
  steps,
  controls,
  scoringRules,
  measuredMetrics,
  tips,
  startLabel,
  onStart,
  practiceLabel,
  onStartPractice,
  demoSlot,
  allowSkip = true,
  onClose,
  children,
}: InstructionScreenProps) {
  const skip = useSettingsStore((s) => Boolean(s.skipInstructions[sectionId]));
  const setSkip = useSettingsStore((s) => s.setSkipInstructions);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "Enter" &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        onStart();
      }
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, onStart]);

  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 text-left">
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription className="max-w-2xl text-foreground/85">
              {summary}
            </CardDescription>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-[6px] border bg-muted/40 px-3 py-1.5 text-xs font-medium tabular-nums text-foreground">
            <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{durationLabel}</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6 text-sm text-left">
        {children}

        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="how-it-works-heading" className="space-y-3">
            <h2
              id="how-it-works-heading"
              className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              How it works
            </h2>
            <ol className="space-y-2.5">
              {steps.map((step, idx) => (
                <li
                  key={step.title}
                  className="flex items-start gap-3 rounded-[8px] border bg-muted/20 p-3"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-primary text-xs font-semibold tabular-nums text-primary-foreground">
                    {idx + 1}
                  </span>
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">{step.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {demoSlot ? (
            <section aria-label="Interactive preview" className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Live demo (unscored)
              </h2>
              {demoSlot}
            </section>
          ) : (
            <section aria-labelledby="metrics-heading" className="space-y-3">
              <h2
                id="metrics-heading"
                className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                <Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                What the result measures
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {measuredMetrics.map((metric) => (
                  <div
                    key={metric}
                    className="rounded-[8px] border bg-muted/20 px-3 py-2 text-xs font-medium text-foreground"
                  >
                    {metric}
                  </div>
                ))}
              </div>
              <div className="rounded-[8px] border bg-muted/20 p-3 text-xs">
                <p className="font-semibold text-foreground">Scoring and level rules</p>
                <p className="mt-1 text-muted-foreground leading-relaxed">
                  {scoringRules}
                </p>
              </div>
            </section>
          )}
        </div>

        {demoSlot ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-[8px] border bg-muted/20 p-3.5 text-xs">
              <p className="font-semibold text-foreground">Scoring and level rules</p>
              <p className="mt-1 text-muted-foreground leading-relaxed">
                {scoringRules}
              </p>
            </div>
            <div className="rounded-[8px] border bg-muted/20 p-3.5 text-xs">
              <p className="font-semibold text-foreground">What the result measures</p>
              <p className="mt-1 text-muted-foreground leading-relaxed">
                {measuredMetrics.join(", ")}
              </p>
            </div>
          </div>
        ) : null}

        <section aria-labelledby="controls-heading" className="space-y-2.5">
          <h2
            id="controls-heading"
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Controls
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
            <div className="flex items-start gap-2 rounded-[8px] border bg-background p-3">
              <MousePointer className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">Mouse</p>
                <p className="mt-0.5 text-muted-foreground">{controls.mouse}</p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-[8px] border bg-background p-3">
              <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">Touch</p>
                <p className="mt-0.5 text-muted-foreground">{controls.touch}</p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-[8px] border bg-background p-3">
              <Keyboard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">Keyboard</p>
                <p className="mt-0.5 text-muted-foreground">{controls.keyboard}</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="tips-heading" className="space-y-2">
          <h2
            id="tips-heading"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            <Lightbulb className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Three short tips
          </h2>
          <ul className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
            {tips.map((tip) => (
              <li key={tip} className="rounded-[8px] border bg-muted/20 p-3 leading-relaxed">
                {tip}
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-col gap-4 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          {allowSkip ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={skip}
                onChange={(e) => setSkip(sectionId, e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Skip instructions next time for this section</span>
            </label>
          ) : (
            <span className="text-xs text-muted-foreground">Press Enter to start</span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {onClose ? (
              <Button size="lg" onClick={onClose}>
                Return to session
              </Button>
            ) : (
              <>
                {onStartPractice && practiceLabel ? (
                  <Button variant="outline" size="lg" onClick={onStartPractice}>
                    {practiceLabel}
                  </Button>
                ) : null}
                <Button size="lg" onClick={onStart}>
                  {startLabel}
                </Button>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
