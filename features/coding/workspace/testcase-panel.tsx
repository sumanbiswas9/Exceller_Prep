"use client";

import React, { useRef } from "react";
import { CheckCircle2, Plus, X, XCircle } from "lucide-react";
import type { ExecuteResponsePayload } from "@/app/api/execute/route";
import type { SanitizedProblem } from "@/lib/coding/schema";
import { cn } from "@/lib/utils";

export interface TestcasePanelProps {
  publicTests: SanitizedProblem["publicTests"];
  lastRun: ExecuteResponsePayload | null;
  activeCaseTab: string;
  setActiveCaseTab: (tab: string) => void;
  showCustomCaseTab: boolean;
  setShowCustomCaseTab: (show: boolean) => void;
  customInput: string;
  setCustomInput: (value: string) => void;
}

/**
 * Memoized LeetCode-style testcase tab panel.
 * Prevents re-rendering expected/actual output DOM on every CodeMirror keystroke.
 */
export const TestcasePanel = React.memo(function TestcasePanel({
  publicTests,
  lastRun,
  activeCaseTab,
  setActiveCaseTab,
  showCustomCaseTab,
  setShowCustomCaseTab,
  customInput,
  setCustomInput,
}: TestcasePanelProps) {
  const customInputRef = useRef<HTMLTextAreaElement | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Test cases">
        {publicTests.map((tc, idx) => {
          const tabKey = String(idx);
          const isActive = activeCaseTab === tabKey;
          const match = lastRun?.results.find((r) => !r.isHidden && r.id === tc.id);
          return (
            <button
              key={tc.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCaseTab(tabKey)}
              className={cn(
                "inline-flex min-h-[30px] items-center gap-1.5 rounded-[6px] border px-2.5 text-xs font-medium transition-colors",
                isActive
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {match ? (
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    match.verdict === "Passed" ? "bg-success" : "bg-destructive"
                  )}
                  aria-hidden="true"
                />
              ) : null}
              <span>Case {idx + 1}</span>
            </button>
          );
        })}

        {showCustomCaseTab || customInput.trim().length > 0 ? (
          <div
            className={cn(
              "inline-flex min-h-[30px] items-center rounded-[6px] border transition-colors",
              activeCaseTab === "custom"
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCaseTab === "custom"}
              onClick={() => setActiveCaseTab("custom")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium"
            >
              {lastRun?.customOutput ? (
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    lastRun.customOutput.verdict === "Passed"
                      ? "bg-success"
                      : "bg-destructive"
                  )}
                  aria-hidden="true"
                />
              ) : null}
              <span>Custom</span>
            </button>
            <button
              type="button"
              aria-label="Remove custom testcase"
              onClick={() => {
                setCustomInput("");
                setShowCustomCaseTab(false);
                setActiveCaseTab("0");
              }}
              className="mr-1 rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <button
          type="button"
          aria-label="Add custom testcase"
          title="Custom testcase"
          onClick={() => {
            setShowCustomCaseTab(true);
            setActiveCaseTab("custom");
            window.setTimeout(() => customInputRef.current?.focus(), 40);
          }}
          className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-dashed border-border bg-background text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {lastRun?.compileError ? (
        <pre className="whitespace-pre-wrap rounded-[6px] border border-destructive/35 bg-destructive/10 p-2.5 font-mono text-[11px] text-destructive">
          {lastRun.compileError}
        </pre>
      ) : null}

      {activeCaseTab === "custom" ? (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <label
              htmlFor="custom-stdin-box"
              className="block text-[11px] font-medium text-muted-foreground"
            >
              Custom Input (stdin)
            </label>
            <textarea
              id="custom-stdin-box"
              ref={customInputRef}
              rows={3}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Paste custom input here…"
              className="w-full rounded-[6px] border bg-background p-2 font-mono text-xs"
            />
          </div>

          {lastRun?.customOutput ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-muted-foreground">Output</span>
                <span className="tabular-nums text-muted-foreground">
                  {lastRun.customOutput.verdict} · {lastRun.customOutput.timeMs}ms
                </span>
              </div>
              <pre className="whitespace-pre-wrap rounded-[6px] border bg-muted/30 p-2 font-mono text-xs text-foreground">
                {lastRun.customOutput.stdout || "(empty output)"}
              </pre>
              {lastRun.customOutput.stderr ? (
                <pre className="whitespace-pre-wrap rounded-[6px] border border-destructive/35 bg-destructive/10 p-2 font-mono text-[11px] text-destructive">
                  {lastRun.customOutput.stderr}
                </pre>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Click Run to execute your code against this custom input alongside public cases.
            </p>
          )}
        </div>
      ) : (
        (() => {
          const idx = Math.min(
            Number(activeCaseTab) || 0,
            Math.max(0, publicTests.length - 1)
          );
          const tc = publicTests[idx];
          if (!tc) {
            return (
              <p className="text-muted-foreground">
                No public testcases available. Click + to add a custom case.
              </p>
            );
          }
          const runMatch = lastRun?.results.find(
            (r) => !r.isHidden && r.id === tc.id
          );
          return (
            <div className="space-y-2.5">
              {runMatch ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 font-semibold",
                      runMatch.verdict === "Passed" ? "text-success" : "text-destructive"
                    )}
                  >
                    {runMatch.verdict === "Passed" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {runMatch.verdict}
                  </span>
                  <span className="tabular-nums text-[11px] text-muted-foreground">
                    {runMatch.timeMs}ms
                  </span>
                </div>
              ) : null}

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Input</p>
                <pre className="overflow-x-auto whitespace-pre-wrap rounded-[6px] border bg-muted/30 p-2 font-mono text-xs text-foreground">
                  {tc.input}
                </pre>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Expected Output
                  </p>
                  <pre className="overflow-x-auto whitespace-pre-wrap rounded-[6px] border bg-muted/30 p-2 font-mono text-xs text-foreground">
                    {tc.expectedOutput}
                  </pre>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Your Output
                  </p>
                  <pre
                    className={cn(
                      "overflow-x-auto whitespace-pre-wrap rounded-[6px] border p-2 font-mono text-xs",
                      !runMatch
                        ? "bg-muted/20 text-muted-foreground"
                        : runMatch.verdict === "Passed"
                          ? "border-success/35 bg-success/10 text-foreground"
                          : "border-destructive/35 bg-destructive/10 text-foreground"
                    )}
                  >
                    {runMatch
                      ? runMatch.actualOutput || "(empty output)"
                      : "Run code to see output"}
                  </pre>
                </div>
              </div>

              {runMatch?.stderr ? (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-destructive">Stderr</p>
                  <pre className="overflow-x-auto whitespace-pre-wrap rounded-[6px] border border-destructive/35 bg-destructive/10 p-2 font-mono text-[11px] text-destructive">
                    {runMatch.stderr}
                  </pre>
                </div>
              ) : null}
            </div>
          );
        })()
      )}
    </div>
  );
});
