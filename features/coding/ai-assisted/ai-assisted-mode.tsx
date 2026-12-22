"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  ShieldAlert,
} from "lucide-react";
import { CODING_CONFIG } from "@/lib/coding/config";
import type { IntegrityLogEvent } from "@/lib/coding/analytics";
import { scorePromptQualityClient } from "@/lib/coding/scaffold";
import type { SanitizedProblem } from "@/lib/coding/schema";
import { getClientSessionHeader } from "@/lib/generators/fetch-section";
import { useProgressStore } from "@/store/progress-store";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { InstructionScreen } from "@/components/assessment/instruction-screen";
import { cn } from "@/lib/utils";
import {
  CodingWorkspace,
  type ProblemWorkspaceState,
} from "../workspace/coding-workspace";

interface GenerationLogItem {
  id: number;
  prompt: string;
  status: "inserted" | "blocked";
  tokensCharged: number;
  message?: string;
  flags: string[];
}

interface ScoreReport {
  source: "gemini" | "fallback";
  totalScore100: number;
  marksOutOf10: number;
  criteria: {
    aiLiteracy: { score: number; evidence: string; feedback: string };
    promptQuality: { score: number; evidence: string; feedback: string };
    problemSolving: { score: number; evidence: string; feedback: string };
    reviewAndAdapt: { score: number; evidence: string; feedback: string };
    strongerPromptExample: string;
  };
}

export function AiAssistedMode() {
  const recordCodingEvent = useProgressStore((s) => s.recordCodingEvent);

  const [phase, setPhase] = useState<"intro" | "loading" | "active" | "results">("intro");
  const [problemCount, setProblemCount] = useState<1 | 2>(1);
  const [attemptId, setAttemptId] = useState("");
  const [problems, setProblems] = useState<SanitizedProblem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [showReviewNotes, setShowReviewNotes] = useState(false);
  const [reviewNotes, setReviewNotes] = useState("");

  // Code-generation-only prompt state & server-authoritative token ledger
  const [chatInput, setChatInput] = useState("");
  const [logs, setLogs] = useState<GenerationLogItem[]>([]);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [ledger, setLedger] = useState({
    used: 0,
    remaining: CODING_CONFIG.aiAssisted.sharedTokenBudget,
    budget: CODING_CONFIG.aiAssisted.sharedTokenBudget,
    warn75: false,
  });

  const lastAiCodeRef = useRef<string | null>(null);
  const editedAfterInsertRef = useRef(false);
  const logSeqRef = useRef(0);
  const [scoreReport, setScoreReport] = useState<ScoreReport | null>(null);
  const [integrityLog, setIntegrityLog] = useState<IntegrityLogEvent[]>([]);
  const [scoringBusy, setScoringBusy] = useState(false);

  const livePromptHeuristic = useMemo(
    () => scorePromptQualityClient(chatInput, logs.some((l) => l.status === "inserted")),
    [chatInput, logs]
  );

  const estNextTokens = useMemo(
    () =>
      chatInput.trim().length > 0
        ? Math.ceil(chatInput.trim().length / 4) +
          CODING_CONFIG.aiAssisted.minReplyReserveTokens
        : 0,
    [chatInput]
  );

  const startRound = async () => {
    setPhase("loading");
    setError(null);
    setLogs([]);
    setChatInput("");
    setAssistantError(null);
    setScoreReport(null);
    setReviewNotes("");
    setShowReviewNotes(false);
    lastAiCodeRef.current = null;
    editedAfterInsertRef.current = false;
    logSeqRef.current = 0;
    setLedger({
      used: 0,
      remaining: CODING_CONFIG.aiAssisted.sharedTokenBudget,
      budget: CODING_CONFIG.aiAssisted.sharedTokenBudget,
      warn75: false,
    });

    try {
      const res = await fetch(
        `/api/problems/next?mode=ai-assisted&difficulty=Medium&count=${problemCount}`
      );
      if (!res.ok) throw new Error("Unable to load AI-Assisted tasks.");
      const data = (await res.json()) as { problems: SanitizedProblem[] };
      if (data.problems.length === 0) throw new Error("No medium problems available.");
      setAttemptId(`ai-${Date.now()}`);
      setProblems(data.problems);
      setPhase("active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start round.");
      setPhase("intro");
    }
  };

  const generateCode = async (
    problem: SanitizedProblem,
    language: "java" | "c" | "cpp",
    insertCode: (code: string) => void
  ) => {
    const message = chatInput.trim();
    if (!message || assistantBusy) return;
    setAssistantBusy(true);
    setAssistantError(null);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientSessionHeader(),
        },
        body: JSON.stringify({
          attemptId,
          problemId: problem.id,
          language,
          message,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        code?: string | null;
        flags?: string[];
        error?: string;
        blocked?: boolean;
        tokensCharged?: number;
        ledger?: typeof ledger;
      };
      if (data.ledger) setLedger(data.ledger);

      logSeqRef.current += 1;
      const entryId = logSeqRef.current;

      // Guardrail rejection (zero-token pre-API or model-side refusal)
      if (res.status === 422 || data.blocked || !data.code) {
        if (!res.ok && res.status !== 422) {
          setAssistantError(data.error ?? "Generation failed. No tokens deducted.");
          return;
        }
        setLogs((prev) => [
          ...prev,
          {
            id: entryId,
            prompt: message,
            status: "blocked",
            tokensCharged: data.tokensCharged ?? 0,
            message:
              data.error ||
              data.reply ||
              "Code generation only — explanations, hints, and off-topic requests are blocked.",
            flags: data.flags ?? ["off_topic"],
          },
        ]);
        return;
      }

      // Auto-insert structured generated code directly into editor (NO prose text shown)
      lastAiCodeRef.current = data.code;
      insertCode(data.code);
      setLogs((prev) => [
        ...prev,
        {
          id: entryId,
          prompt: message,
          status: "inserted",
          tokensCharged: data.tokensCharged ?? 0,
          flags: data.flags ?? [],
        },
      ]);
      setChatInput("");
    } catch {
      setAssistantError("Network error. No tokens were deducted.");
    } finally {
      setAssistantBusy(false);
    }
  };

  const handleFinish = useCallback(
    async (states: Record<string, ProblemWorkspaceState>, integrity: IntegrityLogEvent[]) => {
      if (problems.length === 0) return;
      setIntegrityLog(integrity);
      setScoringBusy(true);
      setPhase("results");

      const userPrompts = logs.map((l) => ({
        text: l.prompt.slice(0, 500),
        flags: l.flags,
      }));

      const primaryProblem = problems[0]!;
      const avgTestScorePct =
        problems.reduce((sum, prob) => {
          const latest = states[prob.id]?.submissions[0];
          return sum + (latest ? latest.payload.weightedScorePct : 0);
        }, 0) / problems.length;

      try {
        const res = await fetch("/api/coding/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            problemId: primaryProblem.id,
            testScorePct: Math.round(avgTestScorePct * 10) / 10,
            planSummary: userPrompts[0]?.text ?? "",
            prompts: userPrompts,
            tokensUsed: ledger.used,
            editedAfterAiInsert: editedAfterInsertRef.current,
            validationNotes: reviewNotes.trim(),
            runCount: problems.reduce((sum, p) => sum + (states[p.id]?.runs ?? 0), 0),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as ScoreReport;
          setScoreReport(data);

          for (const prob of problems) {
            const st = states[prob.id];
            const latestSub = st?.submissions[0];
            const probTestPct = latestSub ? latestSub.payload.weightedScorePct : 0;

            recordCodingEvent({
              attemptId,
              problemId: prob.id,
              title: prob.title,
              mode: "ai-assisted",
              category: prob.category,
              difficulty: prob.difficulty,
              language: st?.language ?? "java",
              runs: st?.runs ?? 0,
              submissions: st?.submissions.length ?? 0,
              verdicts: st?.verdicts ?? [],
              publicPassed: latestSub
                ? latestSub.payload.results.filter((r) => !r.isHidden && r.verdict === "Passed").length
                : 0,
              publicTotal: prob.publicTests.length,
              hiddenPassed: latestSub
                ? latestSub.payload.results.filter((r) => r.isHidden && r.verdict === "Passed").length
                : 0,
              hiddenTotal: prob.hiddenTestCount,
              finalVerdict: !latestSub
                ? "Unsubmitted"
                : probTestPct === 100
                  ? "Accepted"
                  : probTestPct > 0
                    ? "Partial"
                    : "Failed",
              scorePct: data.totalScore100,
              timeToFirstRunSec: st?.timeToFirstRunSec ?? null,
              timeToAcceptedSec: st?.timeToAcceptedSec ?? null,
              totalTimeSec: CODING_CONFIG.aiAssisted.durationMinutes * 60,
              compileErrorCount: st?.compileErrors ?? 0,
              hintsUsed: 0,
              solvedIndependently: false,
              assistantMessages: userPrompts.length,
              tokensUsed: ledger.used,
              promptFlags: userPrompts.flatMap((p) => p.flags),
              editsAfterAiInsert: editedAfterInsertRef.current,
              aiCriteriaScores: {
                aiLiteracy: data.criteria.aiLiteracy.score,
                promptQuality: data.criteria.promptQuality.score,
                problemSolving: data.criteria.problemSolving.score,
                reviewAndAdapt: data.criteria.reviewAndAdapt.score,
              },
              integrityEvents: integrity,
            });
          }
        }
      } finally {
        setScoringBusy(false);
      }
    },
    [attemptId, ledger.used, logs, problems, recordCodingEvent, reviewNotes]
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
          title="AI-Assisted Coding (Round 4)"
          summary="Write one focused code-generation prompt inside your 2,000-token budget. Generated code inserts directly into the editor with no explanation text."
          durationLabel={`${problemCount} problem(s) · ${CODING_CONFIG.aiAssisted.durationMinutes} min · ${CODING_CONFIG.aiAssisted.sharedTokenBudget} tokens · 10 marks`}
          steps={[
            { title: "Prompt for code only", detail: "Specify the data structure, steps, complexity, and edge cases. Explanations, hints, and off-topic chat are blocked." },
            { title: "Auto-inserted code", detail: "When you press Generate, properly formatted code inserts directly into the editor with zero prose." },
            { title: "Test, refine & submit", detail: "Run tests, adjust or request targeted code fixes, and submit when ready." },
          ]}
          controls={{
            mouse: "Write your implementation prompt and click Generate code.",
            touch: "Use the segmented control to switch between Problem, Code, Console, and AI.",
            keyboard: "Ctrl/Cmd+Enter inside the prompt generates code; inside the editor runs public tests.",
          }}
          scoringRules="100 pts scaled to 10 marks: 40 tests + 15 AI Literacy + 15 Prompt Quality + 15 Problem-Solving + 15 Review & Adapt."
          measuredMetrics={[
            "Test score (40%)",
            "AI Literacy & Prompt Quality (30%)",
            "Problem-Solving & Review/Adapt (30%)",
            "Tokens used vs 2,000 budget",
          ]}
          tips={[
            "Do not ask the assistant to explain the question or give hints — guardrails block those requests.",
            "Include failing input, expected, and actual output when asking for a code fix.",
            "Verify edge cases (empty, duplicates, negatives, overflow) before submitting.",
          ]}
          startLabel="Start 45-min AI-Assisted round"
          onStart={() => void startRound()}
        >
          <div className="flex flex-wrap gap-2 rounded-[8px] border bg-muted/20 p-3 text-xs">
            <span className="self-center font-medium text-muted-foreground">Problems:</span>
            {([1, 2] as const).map((cnt) => (
              <Button
                key={cnt}
                size="sm"
                variant={problemCount === cnt ? "default" : "outline"}
                onClick={() => setProblemCount(cnt)}
              >
                {cnt} medium problem{cnt === 2 ? "s" : ""}
              </Button>
            ))}
          </div>
        </InstructionScreen>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Preparing Round 4 workspace…
      </div>
    );
  }

  if (phase === "results") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="text-xl font-semibold">
              AI-Assisted Scorecard{" "}
              {scoreReport ? `— ${scoreReport.marksOutOf10} / 10 marks` : ""}
            </h1>
            <p className="text-xs tabular-nums text-muted-foreground">
              Tokens used: {ledger.used} / {ledger.budget} · Integrity events:{" "}
              {integrityLog.length}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setPhase("intro")}>
              New round
            </Button>
            <Link href="/coding" className={buttonVariants({ variant: "default" })}>
              Coding Hub
            </Link>
          </div>
        </div>

        {scoringBusy ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Evaluating 4 official criteria (1 batched call, not deducted from your budget)…
          </div>
        ) : scoreReport ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["AI Literacy", scoreReport.criteria.aiLiteracy],
                  ["Prompt Quality", scoreReport.criteria.promptQuality],
                  ["Problem-Solving", scoreReport.criteria.problemSolving],
                  ["Review & Adapt", scoreReport.criteria.reviewAndAdapt],
                ] as const
              ).map(([label, item]) => (
                <Card key={label}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm">{label}</CardTitle>
                      <Badge variant="outline" className="tabular-nums">
                        {item.score}/10
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <Progress value={item.score * 10} />
                    <p className="italic text-muted-foreground">&ldquo;{item.evidence}&rdquo;</p>
                    <p className="text-foreground">{item.feedback}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">What a stronger prompt looks like</CardTitle>
              </CardHeader>
              <CardContent className="text-xs leading-relaxed text-foreground">
                {scoreReport.criteria.strongerPromptExample}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <CodingWorkspace
      title="AI-Assisted Coding (Round 4)"
      exitHref="/coding"
      attemptId={attemptId}
      durationSeconds={CODING_CONFIG.aiAssisted.durationMinutes * 60}
      problems={problems}
      showAssistantPane
      assistantLabel="Code Generator"
      onProblemCodeChange={(_, nextCode) => {
        if (lastAiCodeRef.current && nextCode !== lastAiCodeRef.current) {
          editedAfterInsertRef.current = true;
        }
      }}
      assistantSlot={({ problem, language, insertCode }) => (
        <div className="flex h-full flex-col overflow-hidden text-xs">
          {/* Token budget bar */}
          <div className="space-y-1 border-b bg-muted/30 p-3">
            <div className="flex items-center justify-between tabular-nums">
              <span className="font-semibold">
                Tokens: {ledger.used} / {ledger.budget}
              </span>
              <span
                className={cn(
                  ledger.warn75 ? "font-semibold text-warning" : "text-muted-foreground"
                )}
              >
                {ledger.remaining} left
              </span>
            </div>
            <Progress value={(ledger.used / ledger.budget) * 100} />
            <p className="text-[10px] text-muted-foreground">
              Prompt + signature only · no problem text shared · auto-inserts code
            </p>
            {ledger.warn75 ? (
              <p className="text-[11px] text-warning">
                75%+ of token budget used. Keep prompts concise.
              </p>
            ) : null}
          </div>

          {/* Compact generation log (NO prose explanations or duplicate code blocks) */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {logs.length === 0 ? (
              <div className="rounded-[6px] border border-dashed bg-muted/20 p-3 text-muted-foreground">
                <p className="font-medium text-foreground">Prompt-only code generator</p>
                <p className="mt-1 leading-relaxed">
                  Only your prompt and the required method signature are sent to the AI — no problem statement or editor code is shared. Describe the inputs, outputs, data structure, and logic to generate formatted code.
                </p>
              </div>
            ) : (
              logs.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "space-y-1 rounded-[6px] border p-2.5",
                    item.status === "inserted"
                      ? "border-success/35 bg-success/5"
                      : "border-warning/40 bg-warning/10"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      {item.status === "inserted" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-warning" />
                      )}
                      {item.status === "inserted"
                        ? "Code inserted into editor"
                        : "Request blocked"}
                    </span>
                    <span className="tabular-nums text-[10px] text-muted-foreground">
                      {item.tokensCharged} tok
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-muted-foreground">
                    Prompt: {item.prompt}
                  </p>
                  {item.status === "blocked" && item.message ? (
                    <p className="text-[11px] text-foreground">{item.message}</p>
                  ) : null}
                  {item.flags.length > 0 ? (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.flags.map((f) => (
                        <Badge key={f} variant="warning">
                          {f}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}

            {/* Optional collapsible review notes */}
            <div className="rounded-[6px] border bg-muted/15">
              <button
                type="button"
                onClick={() => setShowReviewNotes((v) => !v)}
                className="flex w-full items-center justify-between px-2.5 py-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                <span>Optional trace / edge-case notes</span>
                {showReviewNotes ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showReviewNotes ? (
                <div className="border-t p-2">
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Briefly note samples/edge cases verified…"
                    className="w-full rounded border bg-background p-1.5 text-xs"
                  />
                </div>
              ) : null}
            </div>
          </div>

          {/* Single code-generation prompt composer */}
          <div className="space-y-2 border-t bg-card p-3">
            {assistantError ? (
              <p className="text-[11px] text-destructive">{assistantError}</p>
            ) : null}
            <div className="flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>Prompt quality: {livePromptHeuristic.score}/100</span>
              <span>
                {estNextTokens > 0 ? `Est: ~${estNextTokens} tok` : `${ledger.remaining} tok left`}
              </span>
            </div>
            {chatInput.trim().length > 0 && livePromptHeuristic.warnings[0] ? (
              <p className="text-[11px] text-warning">{livePromptHeuristic.warnings[0]}</p>
            ) : null}
            <textarea
              rows={4}
              maxLength={CODING_CONFIG.aiAssisted.maxMessageChars}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void generateCode(problem, language, insertCode);
                }
              }}
              placeholder="Write the exact spec: signature, inputs, outputs, data structure, steps, and edge cases…"
              className="w-full rounded-[6px] border bg-background p-2.5 text-xs leading-relaxed"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] tabular-nums text-muted-foreground">
                {chatInput.length}/{CODING_CONFIG.aiAssisted.maxMessageChars} chars · Ctrl+Enter
              </span>
              <Button
                size="sm"
                disabled={
                  assistantBusy ||
                  !chatInput.trim() ||
                  estNextTokens > ledger.remaining
                }
                onClick={() => void generateCode(problem, language, insertCode)}
                className="gap-1.5"
              >
                {assistantBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {logs.some((l) => l.status === "inserted") ? "Regenerate code" : "Generate code"}
              </Button>
            </div>
          </div>
        </div>
      )}
      onFinishAttempt={(states, integrity) => void handleFinish(states, integrity)}
    />
  );
}
