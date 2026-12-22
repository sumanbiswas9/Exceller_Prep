"use client";

import * as React from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export interface OptionCardProps {
  index: number;
  label: string;
  selected: boolean;
  mode?: "test" | "review";
  isCorrect?: boolean;
  disabled?: boolean;
  onSelect: (index: number) => void;
}

export const OptionCard = React.memo(function OptionCard({
  index,
  label,
  selected,
  mode = "test",
  isCorrect = false,
  disabled = false,
  onSelect,
}: OptionCardProps) {
  const letter = LETTERS[index] ?? String(index + 1);

  const reviewCorrect = mode === "review" && isCorrect;
  const reviewWrong = mode === "review" && selected && !isCorrect;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(index)}
      aria-pressed={selected}
      className={cn(
        "flex min-h-[56px] w-full items-start gap-3 rounded-[8px] border px-4 py-3 text-left text-[15px] leading-relaxed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
        reviewCorrect
          ? "border-success bg-success/10 text-foreground"
          : reviewWrong
            ? "border-destructive bg-destructive/10 text-foreground"
            : selected
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border bg-card text-foreground hover:bg-accent/60"
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border text-xs font-semibold tabular-nums",
          reviewCorrect
            ? "border-success bg-success text-success-foreground"
            : reviewWrong
              ? "border-destructive bg-destructive text-destructive-foreground"
              : selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/40 text-muted-foreground"
        )}
      >
        {reviewCorrect ? (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        ) : reviewWrong ? (
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          letter
        )}
      </span>
      <span className="min-w-0 flex-1 break-words">{label}</span>
    </button>
  );
});
