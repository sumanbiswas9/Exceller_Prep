"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Lightbulb, Loader2, Send } from "lucide-react";
import { BUG_FAMILIES, CODING_CONFIG, type BugFamily } from "@/lib/coding/config";
import type { IntegrityLogEvent } from "@/lib/coding/analytics";
import type { DiffLine } from "@/lib/coding/diff";
import type { SanitizedProblem } from "@/lib/coding/schema";
import { getClientSessionHeader } from "@/lib/generators/fetch-section";
import { useProgressStore } from "@/store/progress-store";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InstructionScreen } from "@/components/assessment/instruction-screen";
import { cn } from "@/lib/utils";
import {
  CodingWorkspace,
  type ProblemWorkspaceState,
} from "../workspace/coding-workspace";

const CHECKLIST_STEPS = ["Read spec", "Trace", "Isolate", "Fix", "Verify"] as const;

interface RevealedDebugReport {
  source: "gemini" | "authored";
  bugs: Array<{ type: BugFamily; line: number; explanation: string }>;
  fixedCode: string;
  linesChangedUser: number;
  linesChangedReference: number;
  largeRewriteFlag: boolean;
  diffUserVsFixed: DiffLine[];
  notesReview: { matchedCount: number; summary: string; missedPoint: string } | null;
}

export function DebuggingMode() {
  const recordCodingEvent = useProgressStore((s) => s.recordCodingEvent);

  const [phase, setPhase] = useState<"intro" | "loading" | "active" | "results">("intro");
  const [learnMode, setLearnMode] = useState(false);
  const [useAiGenerator, setUseAiGenerator] = useState(true);
  const [bugFamily, setBugFamily] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [debugSessionId, setDebugSessionId] = useState("");
  const [sourceLabel, setSourceLabel] = useState<"gemini" | "authored">("authored");
  const [problem, setProblem] = useState<SanitizedProblem | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [bugNotes, setBugNotes] = useState("");
  const [hintsShown, setHintsShown] = useState<Array<{ level: number; hint: string }>>([]);
  const [hintLoading, setHintLoading] = useState(false);
  const [coachTurns, setCoachTurns] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [coachInput, setCoachInput] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);

  const [finalState, setFinalState] = useState<ProblemWorkspaceState | null>(null);
  const [integrityLog, setIntegrityLog] = useState<IntegrityLogEvent[]>([]);
  const [reveal, setReveal] = useState<RevealedDebugReport | null>(null);

  const startRound = async () => {
    setPhase("loading");
    setError(null);
    setNotice(null);
    setHintsShown([]);
    setCoachTurns([]);
    setCoachInput("");
    setCoachError(null);
    setBugNotes("");
    setCheckedSteps({});
    setReveal(null);

    try {
      const res = await fetch("/api/coding/debug-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "java",
          bugFamily: bugFamily || undefined,
          useAiGenerator,
        }),
      });
      const data = (await res.json()) as {
        debugSessionId: string;
        source: "gemini" | "authored";
        notice?: string;
        problem: SanitizedProblem;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to load debugging task.");

      setDebugSessionId(data.debugSessionId);
      setSourceLabel(data.source);
      setNotice(data.notice ?? null);
      setProblem(data.problem);
      setPhase("active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start debugging round.");
      setPhase("intro");
    }
  };

  const requestHint = async () => {
    if (!learnMode || hintLoading || hintsShown.length >= 3) return;
    setHintLoading(true);
    const nextLevel = (hintsShown.length + 1) as 1 | 2 | 3;
    try {
      const res = await fetch("/api/coding/debug-hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          debugSessionId,
          bugIndex: 0,
          level: nextLevel,
        }),
      });
      const data = (await res.json()) as { level: number; hint: string };
      if (res.ok && data.hint) {
        setHintsShown((prev) => [...prev, data]);
      }
    } finally {
      setHintLoading(false);
    }
  };

  const askDebugCoach = async (
    currentCode: string,
    language: "java" | "c" | "cpp",
    latestTestSummary: string
  ) => {
    const message = coachInput.trim();
    const userCount = coachTurns.filter((t) => t.role === "user").length;
    if (!problem || !message || coachBusy || userCount >= CODING_CONFIG.debugging.maxCoachMessages) return;
    setCoachBusy(true);
    setCoachError(null);
    try {
      const res = await fetch("/api/coding/debug-coach", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientSessionHeader(),
        },
        body: JSON.stringify({
          problemId: problem.id,
          language,
          message,
          currentCode: currentCode.slice(0, 4000),
          latestTestSummary,
          hintLevelUsed: hintsShown.length,
          history: coachTurns.slice(-8),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setCoachError(data.error ?? "Debug Coach unavailable.");
        return;
      }
      setCoachTurns((prev) => [
        ...prev,
        { role: "user", content: message },
        { role: "assistant", content: data.reply ?? "" },
      ]);
      setCoachInput("");
    } catch {
      setCoachError("Network error contacting Debug Coach.");
    } finally {
      setCoachBusy(false);
    }
  };

  const handleFinish = useCallback(
    async (states: Record<string, ProblemWorkspaceState>, integrity: IntegrityLogEvent[]) => {
      if (!problem) return;
      const st = states[problem.id] ?? null;
      setFinalState(st);
      setIntegrityLog(integrity);

      const userCode = st?.codeByLang[st.language] ?? problem.debugInfo?.buggyCode ?? "";
      const latestSub = st?.submissions[0];
      const marksPct = latestSub ? latestSub.payload.weightedScorePct : 0;

      let revealed: RevealedDebugReport | null = null;
      try {
        const res = await fetch("/api/coding/debug-reveal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            debugSessionId,
            userCode,
            notes: bugNotes,
            submitted: true,
          }),
        });
        if (res.ok) {
          revealed = (await res.json()) as RevealedDebugReport;
          setReveal(revealed);
        }
      } catch {
        // Proceed cleanly to results even if reveal call fails
      }

      recordCodingEvent({
        attemptId: debugSessionId,
        problemId: problem.id,
        title: problem.title,
        mode: "debugging",
        category: problem.category,
        difficulty: problem.difficulty,
        language: st?.language ?? "java",
        runs: st?.runs ?? 0,
        submissions: st?.submissions.length ?? 0,
        verdicts: st?.verdicts ?? [],
        publicPassed: latestSub
          ? latestSub.payload.results.filter((r) => !r.isHidden && r.verdict === "Passed").length
          : 0,
        publicTotal: problem.publicTests.length,
        hiddenPassed: latestSub
          ? latestSub.payload.results.filter((r) => r.isHidden && r.verdict === "Passed").length
          : 0,
        hiddenTotal: problem.hiddenTestCount,
        finalVerdict: !latestSub
          ? "Unsubmitted"
          : marksPct === 100
            ? "Accepted"
            : marksPct > 0
              ? "Partial"
              : "Failed",
        scorePct: marksPct,
        timeToFirstRunSec: st?.timeToFirstRunSec ?? null,
        timeToAcceptedSec: st?.timeToAcceptedSec ?? null,
        totalTimeSec: CODING_CONFIG.debugging.durationMinutes * 60,
        compileErrorCount: st?.compileErrors ?? 0,
        hintsUsed: hintsShown.length,
        solvedIndependently: marksPct === 100 && hintsShown.length === 0,
        bugFamilies: revealed ? revealed.bugs.map((b) => b.type) : undefined,
        linesChanged: revealed?.linesChangedUser,
        integrityEvents: integrity,
      });

      setPhase("results");
    },
    [bugNotes, debugSessionId, hintsShown.length, problem, recordCodingEvent]
  );

  if (phase === "intro") {
    return (
      <div className="mx-auto max-w-[720px] space-y-4">
        <Link href="/coding" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Coding Hub
        </Link>
        {error ? (
          <div className="rounded-[8px] border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        ) : null}
        <InstructionScreen
          sectionId="technical-mcq"
          allowSkip={false}
          title="Debugging Assessment (Round 3)"
          summary="Inspect broken code, isolate the defects, and apply minimal accurate fixes within 20 minutes."
          durationLabel={`1 problem · ${CODING_CONFIG.debugging.durationMinutes} min · ${CODING_CONFIG.debugging.marks} marks`}
          steps={[
            { title: "Read & trace", detail: "Read the problem spec and trace the failing sample input line by line." },
            { title: "Isolate & fix", detail: "Identify defects across syntax, arithmetic, off-by-one, condition, logic, or edge cases." },
            { title: "Verify minimal fix", detail: "Run public tests and custom edge cases, then submit." },
          ]}
          controls={{
            mouse: "Use checklist, copy examples to stdin, and run/submit.",
            touch: "Switch panes via segmented control above the keyboard.",
            keyboard: "Ctrl/Cmd+Enter runs; Ctrl/Cmd+Shift+Enter opens Submit confirm.",
          }}
          scoringRules="Exam mode disables AI and hints to match the official round. Score = weighted test pass rate scaled to 5 marks. Format follows candidate reports and may vary by drive."
          measuredMetrics={[
            "Weighted score (out of 5 marks)",
            "Lines changed (minimal-fix check)",
            "Bug family accuracy",
            "Notes vs actual bugs review",
          ]}
          tips={[
            "Check loop bounds, map insertion order, and empty/null guards first.",
            "Fix only what is broken — avoid rewriting the whole function.",
            "Write brief bug notes before submitting to compare against actual defects.",
          ]}
          startLabel="Start 20-min debugging round"
          onStart={() => void startRound()}
        >
          <div className="grid gap-3 rounded-[8px] border bg-muted/20 p-3 text-xs sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={useAiGenerator}
                onChange={(e) => setUseAiGenerator(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Generate fresh broken code via AI (falls back to authored)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={learnMode}
                onChange={(e) => setLearnMode(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Learn mode (enable 3-level hint ladder)</span>
            </label>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Focus bug family (optional)
              </label>
              <select
                value={bugFamily}
                onChange={(e) => setBugFamily(e.target.value)}
                className="h-9 w-full rounded-[6px] border bg-background px-2 text-xs"
              >
                <option value="">Any bug family</option>
                {BUG_FAMILIES.map((fam) => (
                  <option key={fam} value={fam}>
                    {fam}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </InstructionScreen>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {useAiGenerator
          ? "Generating and verifying a broken code task…"
          : "Loading verified debugging task…"}
      </div>
    );
  }

  if (phase === "results" && problem) {
    const sub = finalState?.submissions[0];
    const scaledMarks = sub
      ? ((sub.payload.weightedScorePct / 100) * CODING_CONFIG.debugging.marks).toFixed(2)
      : "0.00";

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="text-xl font-semibold">Debugging Results — {scaledMarks} / 5 marks</h1>
            <p className="text-xs text-muted-foreground tabular-nums">
              Task source: {sourceLabel} · Score: {sub?.payload.weightedScorePct ?? 0}% · Integrity events: {integrityLog.length}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setPhase("intro")}>
              New task
            </Button>
            <Link href="/coding" className={buttonVariants({ variant: "default" })}>
              Coding Hub
            </Link>
          </div>
        </div>

        {reveal ? (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Minimal-fix analysis
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs tabular-nums">
                <p>
                  Lines changed by you: <strong>{reveal.linesChangedUser}</strong> · Reference minimal fix:{" "}
                  <strong>{reveal.linesChangedReference}</strong>
                </p>
                {reveal.largeRewriteFlag ? (
                  <p className="text-warning">
                    Note: Your edit touched significantly more lines than the minimal fix. In Round 3, prefer targeted changes.
                  </p>
                ) : null}
                {reveal.notesReview ? (
                  <div className="mt-2 rounded-[6px] border bg-muted/30 p-3">
                    <p className="font-semibold">
                      Bug notes check ({reveal.notesReview.matchedCount}/{reveal.bugs.length} matched)
                    </p>
                    <p className="mt-1 text-muted-foreground">{reveal.notesReview.summary}</p>
                    {reveal.notesReview.missedPoint ? (
                      <p className="mt-1 text-warning">Missed: {reveal.notesReview.missedPoint}</p>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Actual defects ({reveal.bugs.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {reveal.bugs.map((b, i) => (
                  <div key={i} className="rounded-[6px] border bg-muted/20 p-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{b.type}</Badge>
                      <span className="font-mono text-muted-foreground">Line {b.line}</span>
                    </div>
                    <p className="mt-1 text-foreground">{b.explanation}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Diff: your code vs reference fix</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="max-h-96 overflow-auto rounded-[6px] border bg-muted/20 p-3 font-mono text-xs leading-relaxed">
                  {reveal.diffUserVsFixed.map((line, i) => (
                    <div
                      key={i}
                      className={cn(
                        line.type === "added"
                          ? "bg-success/15 text-foreground"
                          : line.type === "removed"
                            ? "bg-destructive/15 text-foreground"
                            : "text-muted-foreground"
                      )}
                    >
                      {line.type === "added" ? "+ " : line.type === "removed" ? "- " : "  "}
                      {line.content}
                    </div>
                  ))}
                </pre>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    );
  }

  if (!problem) return null;

  return (
    <div className="space-y-2">
      {notice ? (
        <div className="rounded-[8px] border border-warning/35 bg-warning/10 px-3 py-2 text-xs">
          {notice}
        </div>
      ) : null}
      <CodingWorkspace
        title={`Debugging (${sourceLabel === "gemini" ? "AI-injected" : "Verified"})`}
        exitHref="/coding"
        attemptId={debugSessionId}
        durationSeconds={CODING_CONFIG.debugging.durationMinutes * 60}
        problems={[problem]}
        showAssistantPane={learnMode}
        assistantLabel="Hints & Checklist"
        extraProblemHeader={(p) =>
          p.debugInfo?.followUp ? (
            <div className="rounded-[6px] border border-primary/30 bg-primary/5 p-2.5 text-xs">
              <strong>Follow-up requirement:</strong> {p.debugInfo.followUp}
            </div>
          ) : null
        }
        extraLeftPanel={() => (
          <div className="space-y-3 border-t pt-3 text-xs">
            <p className="font-semibold uppercase tracking-wide text-muted-foreground">
              Debugging workflow
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CHECKLIST_STEPS.map((step) => {
                const done = Boolean(checkedSteps[step]);
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() =>
                      setCheckedSteps((prev) => ({ ...prev, [step]: !prev[step] }))
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px]",
                      done ? "border-success bg-success/10 text-success" : "text-muted-foreground"
                    )}
                  >
                    {done ? <CheckCircle2 className="h-3 w-3" /> : null}
                    {step}
                  </button>
                );
              })}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Bugs I found (optional — compared against actual defects on submit)
              </label>
              <textarea
                rows={3}
                value={bugNotes}
                onChange={(e) => setBugNotes(e.target.value)}
                placeholder="Briefly note the root causes you spotted…"
                className="w-full rounded-[6px] border bg-background p-2 text-xs"
              />
            </div>
          </div>
        )}
        assistantSlot={({ code, language, lastRun }) => {
          const userCoachCount = coachTurns.filter((t) => t.role === "user").length;
          return (
            <div className="flex h-full flex-col overflow-hidden text-xs">
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                <div className="space-y-2.5">
                  <div>
                    <p className="font-semibold text-foreground">Learn Mode Hint Ladder</p>
                    <p className="text-muted-foreground">
                      Zero AI tokens used. Never reveals fixed code.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={hintLoading || hintsShown.length >= 3}
                    onClick={() => void requestHint()}
                    className="gap-1.5"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    {hintsShown.length >= 3
                      ? "All 3 hints shown"
                      : `Show Level ${hintsShown.length + 1} hint`}
                  </Button>
                  <div className="space-y-2">
                    {hintsShown.map((h) => (
                      <div key={h.level} className="rounded-[6px] border bg-warning/10 p-2.5">
                        <p className="font-semibold">Level {h.level}</p>
                        <p className="mt-0.5 text-foreground">{h.hint}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t pt-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-foreground">Debug Coach (optional)</p>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      {userCoachCount}/{CODING_CONFIG.debugging.maxCoachMessages}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Asks diagnostic questions only — never writes corrected code.
                  </p>
                  <div className="space-y-2">
                    {coachTurns.map((t, i) => (
                      <div
                        key={i}
                        className={cn(
                          "rounded-[6px] border p-2.5",
                          t.role === "user" ? "bg-primary/5" : "bg-muted/30"
                        )}
                      >
                        <p className="mb-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                          {t.role}
                        </p>
                        <p className="whitespace-pre-wrap text-foreground">{t.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t bg-card p-3">
                {coachError ? <p className="text-[11px] text-destructive">{coachError}</p> : null}
                <div className="flex gap-1.5">
                  <input
                    value={coachInput}
                    maxLength={800}
                    onChange={(e) => setCoachInput(e.target.value)}
                    placeholder="Ask about a symptom or edge case…"
                    className="h-9 flex-1 rounded-[6px] border bg-background px-2.5 text-xs"
                  />
                  <Button
                    size="icon"
                    disabled={
                      coachBusy ||
                      !coachInput.trim() ||
                      userCoachCount >= CODING_CONFIG.debugging.maxCoachMessages
                    }
                    onClick={() =>
                      void askDebugCoach(
                        code,
                        language,
                        lastRun ? `${lastRun.passedCount}/${lastRun.totalCount} passed` : "Not run yet"
                      )
                    }
                    aria-label="Ask Debug Coach"
                  >
                    {coachBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
          );
        }}
        onFinishAttempt={(states, integrity) => void handleFinish(states, integrity)}
      />
    </div>
  );
}
