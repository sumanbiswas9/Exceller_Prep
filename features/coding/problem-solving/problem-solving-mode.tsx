"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, Loader2 } from "lucide-react";
import { CODING_CONFIG } from "@/lib/coding/config";
import type { IntegrityLogEvent } from "@/lib/coding/analytics";
import type { SanitizedProblem } from "@/lib/coding/schema";
import { useProgressStore } from "@/store/progress-store";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InstructionScreen } from "@/components/assessment/instruction-screen";
import {
  CodingWorkspace,
  type ProblemWorkspaceState,
} from "../workspace/coding-workspace";

interface RevealedSolution {
  referenceSolution: string;
  explanation: string;
  complexityTarget: string;
}

export function ProblemSolvingMode() {
  const solvedIds = useProgressStore((s) => s.solvedProblemIds);
  const recordCodingEvent = useProgressStore((s) => s.recordCodingEvent);

  const [phase, setPhase] = useState<"intro" | "loading" | "active" | "results">("intro");
  const [practiceHints, setPracticeHints] = useState(false);
  const [excludeSolved, setExcludeSolved] = useState(false);
  const [attemptId, setAttemptId] = useState("");
  const [seed, setSeed] = useState(0);
  const [problems, setProblems] = useState<SanitizedProblem[]>([]);
  const [finalStates, setFinalStates] = useState<Record<string, ProblemWorkspaceState>>({});
  const [integrityLog, setIntegrityLog] = useState<IntegrityLogEvent[]>([]);
  const [solutions, setSolutions] = useState<Record<string, RevealedSolution>>({});
  const [error, setError] = useState<string | null>(null);

  const startRound = async () => {
    setPhase("loading");
    setError(null);
    const excludeQuery = excludeSolved && solvedIds.length > 0 ? `&excludeIds=${solvedIds.join(",")}` : "";
    try {
      const res = await fetch(
        `/api/problems/next?mode=problem-solving&count=${CODING_CONFIG.problemSolving.problemCount}${excludeQuery}`
      );
      if (!res.ok) throw new Error("Unable to load problems.");
      const data = (await res.json()) as { seed: number; problems: SanitizedProblem[] };
      if (data.problems.length === 0) {
        throw new Error("No executable problems matched your filters.");
      }
      setAttemptId(`ps-${Date.now()}`);
      setSeed(data.seed);
      setProblems(data.problems);
      setSolutions({});
      setPhase("active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start round.");
      setPhase("intro");
    }
  };

  const handleFinish = useCallback(
    (states: Record<string, ProblemWorkspaceState>, integrity: IntegrityLogEvent[]) => {
      setFinalStates(states);
      setIntegrityLog(integrity);

      for (const p of problems) {
        const st = states[p.id];
        if (!st) continue;
        const latestSub = st.submissions[0];
        const publicPassed = latestSub
          ? latestSub.payload.results.filter((r) => !r.isHidden && r.verdict === "Passed").length
          : 0;
        const publicTotal = p.publicTests.length;
        const hiddenPassed = latestSub
          ? latestSub.payload.results.filter((r) => r.isHidden && r.verdict === "Passed").length
          : 0;
        const hiddenTotal = p.hiddenTestCount;
        const scorePct = latestSub ? latestSub.payload.weightedScorePct : 0;
        const finalVerdict = !latestSub
          ? "Unsubmitted"
          : scorePct === 100
            ? "Accepted"
            : scorePct > 0
              ? "Partial"
              : "Failed";

        recordCodingEvent({
          attemptId,
          problemId: p.id,
          title: p.title,
          mode: "problem-solving",
          category: p.category,
          difficulty: p.difficulty,
          language: st.language,
          runs: st.runs,
          submissions: st.submissions.length,
          verdicts: st.verdicts,
          publicPassed,
          publicTotal,
          hiddenPassed,
          hiddenTotal,
          finalVerdict,
          scorePct,
          timeToFirstRunSec: st.timeToFirstRunSec,
          timeToAcceptedSec: st.timeToAcceptedSec,
          totalTimeSec: CODING_CONFIG.problemSolving.durationMinutes * 60,
          compileErrorCount: st.compileErrors,
          hintsUsed: st.hintsRevealed,
          solvedIndependently: finalVerdict === "Accepted" && st.hintsRevealed === 0,
          integrityEvents: integrity,
        });
      }

      setPhase("results");
    },
    [attemptId, problems, recordCodingEvent]
  );

  const revealSolution = async (problemId: string, language: string) => {
    const res = await fetch("/api/problems/solution", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ problemId, language, submitted: true }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as RevealedSolution;
    setSolutions((prev) => ({ ...prev, [problemId]: data }));
  };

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
          title="Problem Solving — Manual Coding"
          summary="Solve 2 random DSA problems manually in 45 minutes with zero AI assistance."
          durationLabel={`${CODING_CONFIG.problemSolving.problemCount} problems · ${CODING_CONFIG.problemSolving.durationMinutes} min`}
          steps={[
            { title: "Read & plan", detail: "Inspect signature, constraints, and sample I/O for Q1 and Q2." },
            { title: "Code manually", detail: "No AI assistant is available. Write function body inside the harness." },
            { title: "Run & verify", detail: "Use Run for public tests + custom input; Submit checks public & hidden tests." },
          ]}
          controls={{
            mouse: "Use tabs to switch Q1/Q2, Examples, Notes, and Console.",
            touch: "Switch panes via segmented control; symbol toolbar sits under editor.",
            keyboard: "Ctrl/Cmd+Enter runs; Ctrl/Cmd+Shift+Enter opens Submit confirm.",
          }}
          scoringRules="Default mix: 1 Easy + 1 Medium. Last submission counts. Unlimited Runs. Hidden tests report verdict + tag only. Note: format follows candidate reports and may vary by drive."
          measuredMetrics={[
            "Public & hidden tests passed",
            "Time to first run & accepted",
            "Solved independently badge",
            "Integrity audit log (practice only)",
          ]}
          tips={[
            "Solve the Easy problem cleanly first to bank confidence and time.",
            "Test boundary inputs in the custom stdin box before submitting.",
            "Code autosaves every 500ms if you refresh accidentally.",
          ]}
          startLabel="Start 45-min manual round"
          onStart={() => void startRound()}
        >
          <div className="grid gap-3 rounded-[8px] border bg-muted/20 p-3 text-xs sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={practiceHints}
                onChange={(e) => setPracticeHints(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Enable graduated hints (Practice mode)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={excludeSolved}
                onChange={(e) => setExcludeSolved(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Exclude already solved problems</span>
            </label>
          </div>
        </InstructionScreen>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Preparing coding session…
      </div>
    );
  }

  if (phase === "results") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="text-xl font-semibold">Problem Solving Results</h1>
            <p className="text-xs text-muted-foreground tabular-nums">
              Seed #{seed} · Integrity events logged: {integrityLog.length} (tab blurs:{" "}
              {integrityLog.filter((e) => e.type === "tab_blur").length}, external pastes:{" "}
              {integrityLog.filter((e) => e.type === "external_paste").length})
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

        <div className="grid gap-4">
          {problems.map((p, idx) => {
            const st = finalStates[p.id];
            const sub = st?.submissions[0];
            const sol = solutions[p.id];
            return (
              <Card key={p.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">
                      Q{idx + 1}: {p.title}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {p.category} · {p.difficulty} · Runs: {st?.runs ?? 0} · Submissions:{" "}
                      {st?.submissions.length ?? 0} · Hints: {st?.hintsRevealed ?? 0}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={sub?.payload.weightedScorePct === 100 ? "success" : "secondary"}>
                      {sub ? `${sub.payload.weightedScorePct}%` : "Unsubmitted"}
                    </Badge>
                    {sub?.payload.weightedScorePct === 100 && (st?.hintsRevealed ?? 0) === 0 ? (
                      <Badge variant="default" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        Independent
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {!sol ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void revealSolution(p.id, st?.language ?? "java")}
                      className="gap-1.5"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Reveal reference solution
                    </Button>
                  ) : (
                    <div className="space-y-2 rounded-[8px] border bg-muted/20 p-3">
                      <p className="font-semibold">
                        Reference solution ({sol.complexityTarget})
                      </p>
                      <p className="text-muted-foreground">{sol.explanation}</p>
                      <pre className="overflow-x-auto rounded-[6px] border bg-background p-3 font-mono text-xs">
                        {sol.referenceSolution}
                      </pre>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <CodingWorkspace
      title="Problem Solving (No AI)"
      exitHref="/coding"
      attemptId={attemptId}
      durationSeconds={CODING_CONFIG.problemSolving.durationMinutes * 60}
      problems={problems}
      allowHints={practiceHints}
      onFinishAttempt={handleFinish}
    />
  );
}
