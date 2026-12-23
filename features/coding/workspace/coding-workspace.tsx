"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlignLeft,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import type { ExecuteResponsePayload } from "@/app/api/execute/route";
import { saveCodeDraft, loadCodeDraft } from "@/lib/coding/autosave";
import type { IntegrityLogEvent } from "@/lib/coding/analytics";
import { formatCLikeCode } from "@/lib/coding/format";
import {
  CODING_CONFIG,
  LANGUAGE_LABELS,
  type CodingLanguage,
} from "@/lib/coding/config";
import type { SanitizedProblem } from "@/lib/coding/schema";
import { getClientSessionHeader } from "@/lib/generators/fetch-section";
import { ConfirmDialog } from "@/components/assessment/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { TestcasePanel } from "./testcase-panel";
import { WorkspaceTimer } from "./workspace-timer";

const DynamicCodeEditor = dynamic(
  () => import("./code-editor").then((m) => m.CodeEditor),
  { ssr: false, loading: () => <Skeleton className="h-[320px] w-full" /> }
);

const MOBILE_SYMBOLS = ["(", ")", "{", "}", "[", "]", ";", "<", ">", "=", '"', "'", "\t"];

export interface ProblemSubmissionRecord {
  id: string;
  timestamp: string;
  language: CodingLanguage;
  code: string;
  payload: ExecuteResponsePayload;
}

export interface ProblemWorkspaceState {
  problemId: string;
  status: "not_started" | "in_progress" | "run" | "submitted";
  codeByLang: Partial<Record<CodingLanguage, string>>;
  language: CodingLanguage;
  runs: number;
  submissions: ProblemSubmissionRecord[];
  lastRun: ExecuteResponsePayload | null;
  hintsRevealed: number;
  verdicts: string[];
  compileErrors: number;
  timeToFirstRunSec: number | null;
  timeToAcceptedSec: number | null;
}

export interface CodingWorkspaceProps {
  title: string;
  exitHref: string;
  attemptId: string;
  durationSeconds: number;
  problems: SanitizedProblem[];
  showAssistantPane?: boolean;
  assistantLabel?: string;
  assistantSlot?: (ctx: {
    problem: SanitizedProblem;
    code: string;
    language: CodingLanguage;
    lastRun: ExecuteResponsePayload | null;
    insertCode: (code: string) => void;
  }) => React.ReactNode;
  allowHints?: boolean;
  disableSubmit?: boolean;
  disableSubmitReason?: string;
  readOnlyEditor?: boolean;
  onProblemCodeChange?: (problemId: string, code: string) => void;
  onAfterRun?: (problemId: string, payload: ExecuteResponsePayload) => void;
  onAfterSubmit?: (problemId: string, payload: ExecuteResponsePayload, code: string) => void;
  onFinishAttempt: (
    states: Record<string, ProblemWorkspaceState>,
    integrity: IntegrityLogEvent[]
  ) => void;
  extraProblemHeader?: (problem: SanitizedProblem) => React.ReactNode;
  extraLeftPanel?: (problem: SanitizedProblem) => React.ReactNode;
}

export function CodingWorkspace({
  title,
  exitHref,
  attemptId,
  durationSeconds,
  problems,
  showAssistantPane = false,
  assistantLabel = "Assistant",
  assistantSlot,
  allowHints = false,
  disableSubmit = false,
  disableSubmitReason,
  readOnlyEditor = false,
  onProblemCodeChange,
  onAfterRun,
  onAfterSubmit,
  onFinishAttempt,
  extraProblemHeader,
  extraLeftPanel,
}: CodingWorkspaceProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [leftTab, setLeftTab] = useState<"description" | "examples" | "notes" | "submissions">("description");
  const [consoleTab, setConsoleTab] = useState<"testcases" | "output" | "results">("testcases");
  const [mobilePane, setMobilePane] = useState<"problem" | "code" | "console" | "assistant">("code");
  const [tabletAssistantOpen, setTabletAssistantOpen] = useState(false);
  const [fontSize, setFontSize] = useState(14);
  const [customInput, setCustomInput] = useState("");
  const [activeCaseTab, setActiveCaseTab] = useState<string>("0");
  const [showCustomCaseTab, setShowCustomCaseTab] = useState(false);
  const [insertSignal, setInsertSignal] = useState<{ text: string; seq: number } | null>(null);

  // Resizable pane layout (persisted per browser)
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const centerPaneRef = useRef<HTMLElement | null>(null);
  const [leftPct, setLeftPct] = useState(30);
  const [rightPct, setRightPct] = useState(26);
  const [consoleHeightPx, setConsoleHeightPx] = useState(220);
  const [draggingHandle, setDraggingHandle] = useState<"left" | "right" | "console" | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("capgemini-coding-layout-v1");
      if (!raw) return;
      const saved = JSON.parse(raw) as { leftPct?: number; rightPct?: number; consoleHeightPx?: number };
      if (typeof saved.leftPct === "number" && saved.leftPct >= 18 && saved.leftPct <= 55) {
        setLeftPct(saved.leftPct);
      }
      if (typeof saved.rightPct === "number" && saved.rightPct >= 18 && saved.rightPct <= 45) {
        setRightPct(saved.rightPct);
      }
      if (
        typeof saved.consoleHeightPx === "number" &&
        saved.consoleHeightPx >= 120 &&
        saved.consoleHeightPx <= 520
      ) {
        setConsoleHeightPx(saved.consoleHeightPx);
      }
    } catch {
      // Ignore invalid layout preference
    }
  }, []);

  useEffect(() => {
    if (!draggingHandle) return;
    const handleMove = (e: PointerEvent) => {
      if (draggingHandle === "left" && workspaceRef.current) {
        const rect = workspaceRef.current.getBoundingClientRect();
        const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
        const maxPct = showAssistantPane ? Math.min(52, 100 - rightPct - 24) : 60;
        setLeftPct(Math.max(18, Math.min(maxPct, rawPct)));
      } else if (draggingHandle === "right" && workspaceRef.current) {
        const rect = workspaceRef.current.getBoundingClientRect();
        const rawPct = ((rect.right - e.clientX) / rect.width) * 100;
        const maxPct = Math.min(45, 100 - leftPct - 24);
        setRightPct(Math.max(18, Math.min(maxPct, rawPct)));
      } else if (draggingHandle === "console" && centerPaneRef.current) {
        const rect = centerPaneRef.current.getBoundingClientRect();
        const nextHeight = rect.bottom - e.clientY;
        const maxH = Math.max(180, Math.floor(rect.height * 0.65));
        setConsoleHeightPx(Math.max(120, Math.min(maxH, nextHeight)));
      }
    };

    const handleUp = () => {
      setDraggingHandle(null);
      try {
        window.localStorage.setItem(
          "capgemini-coding-layout-v1",
          JSON.stringify({ leftPct, rightPct, consoleHeightPx })
        );
      } catch {
        // Ignore storage quota issues
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [consoleHeightPx, draggingHandle, leftPct, rightPct, showAssistantPane]);

  const startDrag = (handle: "left" | "right" | "console") => (e: React.PointerEvent) => {
    e.preventDefault();
    setDraggingHandle(handle);
  };
  const [inFlight, setInFlight] = useState<"run" | "submit" | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [savedLabel, setSavedLabel] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [showLaptopHint, setShowLaptopHint] = useState(true);
  const [online, setOnline] = useState(true);

  const startedAtRef = useRef<number>(Date.now());
  const autosaveTimerRef = useRef<number | null>(null);
  const insertSeqRef = useRef(0);
  const integrityRef = useRef<IntegrityLogEvent[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const timedOutRef = useRef(false);

  const [states, setStates] = useState<Record<string, ProblemWorkspaceState>>(() => {
    const initial: Record<string, ProblemWorkspaceState> = {};
    for (const p of problems) {
      const defaultLang: CodingLanguage = p.starterCode.java
        ? "java"
        : p.starterCode.cpp
          ? "cpp"
          : "c";
      const starter =
        p.debugInfo?.buggyCode ?? p.starterCode[defaultLang] ?? "";
      initial[p.id] = {
        problemId: p.id,
        status: "not_started",
        language: p.debugInfo?.language ?? defaultLang,
        codeByLang: { [p.debugInfo?.language ?? defaultLang]: starter },
        runs: 0,
        submissions: [],
        lastRun: null,
        hintsRevealed: 0,
        verdicts: [],
        compileErrors: 0,
        timeToFirstRunSec: null,
        timeToAcceptedSec: null,
      };
    }
    return initial;
  });

  const activeProblem = problems[activeIdx];
  const activeState = activeProblem ? states[activeProblem.id] : undefined;
  const currentCode =
    activeProblem && activeState
      ? activeState.codeByLang[activeState.language] ??
        activeProblem.debugInfo?.buggyCode ??
        activeProblem.starterCode[activeState.language] ??
        ""
      : "";

  // Restore saved drafts from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const p of problems) {
        const lang = p.debugInfo?.language ?? (p.starterCode.java ? "java" : "cpp");
        const draft = await loadCodeDraft(attemptId, p.id, lang);
        if (cancelled || !draft) continue;
        setStates((prev) => {
          const cur = prev[p.id];
          if (!cur) return prev;
          return {
            ...prev,
            [p.id]: {
              ...cur,
              status: cur.status === "not_started" ? "in_progress" : cur.status,
              codeByLang: { ...cur.codeByLang, [lang]: draft },
            },
          };
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId, problems]);

  // Network status + neutral integrity event tracking
  useEffect(() => {
    const syncOnline = () => setOnline(navigator.onLine);
    syncOnline();
    const onBlur = () => {
      integrityRef.current.push({
        type: "tab_blur",
        timestamp: new Date().toISOString(),
      });
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        integrityRef.current.push({
          type: "fullscreen_exit",
          timestamp: new Date().toISOString(),
        });
      }
    };
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      abortRef.current?.abort();
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const updateCode = useCallback(
    (nextCode: string, problemId?: string, lang?: CodingLanguage) => {
      const targetProblem = problemId ?? activeProblem?.id;
      const targetLang = lang ?? activeState?.language;
      if (!targetProblem || !targetLang) return;

      setStates((prev) => {
        const cur = prev[targetProblem];
        if (!cur) return prev;
        return {
          ...prev,
          [targetProblem]: {
            ...cur,
            status: cur.status === "not_started" ? "in_progress" : cur.status,
            codeByLang: { ...cur.codeByLang, [targetLang]: nextCode },
          },
        };
      });
      onProblemCodeChange?.(targetProblem, nextCode);

      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = window.setTimeout(() => {
        void saveCodeDraft(attemptId, targetProblem, targetLang, nextCode).then(() => {
          setSavedLabel(true);
          window.setTimeout(() => setSavedLabel(false), 1200);
        });
      }, CODING_CONFIG.autosaveDebounceMs);
    },
    [activeProblem?.id, activeState?.language, attemptId, onProblemCodeChange]
  );

  const insertAssistantCode = useCallback(
    (code: string) => {
      insertSeqRef.current += 1;
      setInsertSignal({ text: code, seq: insertSeqRef.current });
      updateCode(code);
    },
    [updateCode]
  );

  const handleFormatCode = useCallback(() => {
    if (readOnlyEditor) return;
    const formatted = formatCLikeCode(currentCode, 4, true);
    if (!formatted || formatted === currentCode) return;
    insertSeqRef.current += 1;
    setInsertSignal({ text: formatted, seq: insertSeqRef.current });
    updateCode(formatted);
  }, [currentCode, readOnlyEditor, updateCode]);

  const executeCode = useCallback(
    async (action: "run" | "submit") => {
      if (!activeProblem || !activeState || inFlight || !online) return;
      setInFlight(action);
      setExecError(null);
      setSubmitConfirmOpen(false);
      setConsoleTab(action === "submit" ? "results" : "testcases");
      if (window.innerWidth < 768) setMobilePane("console");

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/execute", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getClientSessionHeader(),
          },
          body: JSON.stringify({
            action,
            attemptId,
            problemId: activeProblem.id,
            language: activeState.language,
            code: currentCode,
            customInput: action === "run" ? customInput : undefined,
          }),
          signal: controller.signal,
        });

        const payload = (await res.json()) as ExecuteResponsePayload & { error?: string };
        if (!res.ok) {
          setExecError(payload.error ?? "Execution failed. Please retry.");
          return;
        }

        const elapsedSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        const hasCompileErr = Boolean(payload.compileError);
        const allPassed =
          payload.totalCount > 0 && payload.passedCount === payload.totalCount;

        setStates((prev) => {
          const cur = prev[activeProblem.id];
          if (!cur) return prev;
          const nextVerdicts = [
            ...cur.verdicts,
            hasCompileErr
              ? "Compile Error"
              : allPassed
                ? "Accepted"
                : payload.results.find((r) => r.verdict !== "Passed")?.verdict ?? "Wrong Answer",
          ];
          const nextSubs =
            action === "submit"
              ? [
                  {
                    id: `sub-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    language: cur.language,
                    code: currentCode,
                    payload,
                  },
                  ...cur.submissions,
                ]
              : cur.submissions;

          return {
            ...prev,
            [activeProblem.id]: {
              ...cur,
              status: action === "submit" ? "submitted" : "run",
              runs: action === "run" ? cur.runs + 1 : cur.runs,
              submissions: nextSubs,
              lastRun: payload,
              verdicts: nextVerdicts,
              compileErrors: hasCompileErr ? cur.compileErrors + 1 : cur.compileErrors,
              timeToFirstRunSec:
                cur.timeToFirstRunSec === null ? elapsedSec : cur.timeToFirstRunSec,
              timeToAcceptedSec:
                action === "submit" && allPassed && cur.timeToAcceptedSec === null
                  ? elapsedSec
                  : cur.timeToAcceptedSec,
            },
          };
        });

        if (action === "run") onAfterRun?.(activeProblem.id, payload);
        else onAfterSubmit?.(activeProblem.id, payload, currentCode);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setExecError("Could not reach the execution judge. Please retry.");
      } finally {
        if (!controller.signal.aborted) setInFlight(null);
      }
    },
    [activeProblem, activeState, attemptId, currentCode, customInput, inFlight, onAfterRun, onAfterSubmit, online]
  );

  const handleTimeout = useCallback(() => {
    if (timedOutRef.current) return;
    timedOutRef.current = true;
    onFinishAttempt(states, integrityRef.current);
  }, [onFinishAttempt, states]);

  // Global cross-platform shortcuts (Mac Cmd/Option + Windows/Linux Ctrl/Alt)
  // Skips events already handled by CodeMirror (defaultPrevented) and avoids hijacking text inputs.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const isFormField =
        target !== null &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          (target.isContentEditable && !target.closest(".cm-editor")));

      const isMod = e.metaKey || e.ctrlKey;

      if (
        e.altKey &&
        e.shiftKey &&
        !isMod &&
        (e.code === "KeyF" || e.key.toLowerCase() === "f")
      ) {
        if (isFormField) return;
        e.preventDefault();
        handleFormatCode();
        return;
      }

      if (isMod && e.key === "Enter") {
        if (isFormField) return;
        e.preventDefault();
        if (e.shiftKey) {
          if (!inFlight && online && !disableSubmit) {
            setSubmitConfirmOpen(true);
          }
        } else if (!inFlight && online) {
          void executeCode("run");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disableSubmit, executeCode, handleFormatCode, inFlight, online]);

  const availableLanguages = useMemo<CodingLanguage[]>(() => {
    if (!activeProblem) return ["java"];
    const langs: CodingLanguage[] = [];
    if (activeProblem.starterCode.java || activeProblem.debugInfo?.language === "java") {
      langs.push("java");
    }
    if (activeProblem.starterCode.c || activeProblem.debugInfo?.language === "c") {
      langs.push("c");
    }
    if (activeProblem.starterCode.cpp || activeProblem.debugInfo?.language === "cpp") {
      langs.push("cpp");
    }
    return langs.length > 0 ? langs : ["java"];
  }, [activeProblem]);

  if (!activeProblem || !activeState) return null;

  const dotColor = (s: ProblemWorkspaceState["status"]) =>
    s === "submitted"
      ? "bg-success"
      : s === "run"
        ? "bg-primary"
        : s === "in_progress"
          ? "bg-warning"
          : "bg-muted-foreground/40";

  const assistantContent = showAssistantPane && assistantSlot
    ? assistantSlot({
        problem: activeProblem,
        code: currentCode,
        language: activeState.language,
        lastRun: activeState.lastRun,
        insertCode: insertAssistantCode,
      })
    : null;

  return (
    <div
      className={cn(
        "flex min-h-[calc(100dvh-1.5rem)] w-full flex-col gap-2 md:h-[calc(100dvh-1.5rem)] md:overflow-hidden",
        draggingHandle ? "select-none" : ""
      )}
    >
      {/* Top IDE header */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border bg-card px-3 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="truncate text-sm font-semibold">{title}</h1>
          <div className="flex items-center gap-1" role="tablist" aria-label="Problems">
            {problems.map((p, idx) => {
              const st = states[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={cn(
                    "inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-2.5 text-xs font-medium tabular-nums",
                    idx === activeIdx
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-accent"
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", dotColor(st?.status ?? "not_started"))} />
                  <span>Q{idx + 1}</span>
                </button>
              );
            })}
          </div>
          {savedLabel ? (
            <span className="text-[11px] text-muted-foreground">Saved</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <WorkspaceTimer
            durationSeconds={durationSeconds}
            dangerThresholdSec={CODING_CONFIG.timerWarningSeconds}
            onExpire={handleTimeout}
          />
          <select
            aria-label="Select language"
            value={activeState.language}
            onChange={(e) => {
              const lang = e.target.value as CodingLanguage;
              setStates((prev) => ({
                ...prev,
                [activeProblem.id]: {
                  ...activeState,
                  language: lang,
                  codeByLang: {
                    ...activeState.codeByLang,
                    [lang]:
                      activeState.codeByLang[lang] ??
                      activeProblem.starterCode[lang] ??
                      "",
                  },
                },
              }));
            }}
            className="h-9 rounded-[6px] border bg-background px-2 text-xs"
          >
            {availableLanguages.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
          <select
            aria-label="Font size"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="hidden h-9 rounded-[6px] border bg-background px-2 text-xs sm:block"
          >
            <option value={13}>13px</option>
            <option value={14}>14px</option>
            <option value={16}>16px</option>
          </select>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setResetConfirmOpen(true)}
            aria-label="Reset code"
            title="Reset to starter code"
            className="h-9 w-9"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
          {showAssistantPane ? (
            <Button
              variant="outline"
              size="sm"
              className="hidden md:inline-flex lg:hidden"
              onClick={() => setTabletAssistantOpen(true)}
            >
              {assistantLabel}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onFinishAttempt(states, integrityRef.current)}
          >
            Finish round
          </Button>
          <Link href={exitHref} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Exit
          </Link>
        </div>
      </header>

      {/* One-time mobile laptop hint */}
      {showLaptopHint ? (
        <div className="flex items-center justify-between gap-2 rounded-[8px] border bg-muted/40 px-3 py-2 text-xs text-muted-foreground md:hidden">
          <span>Tip: A laptop keyboard is more comfortable for timed coding.</span>
          <button
            type="button"
            className="font-medium text-primary"
            onClick={() => setShowLaptopHint(false)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Mobile pane segmented control */}
      <div className="flex rounded-[8px] border bg-muted/40 p-1 md:hidden" role="tablist">
        {(["problem", "code", "console", ...(showAssistantPane ? ["assistant"] : [])] as const).map(
          (pane) => (
            <button
              key={pane}
              type="button"
              role="tab"
              aria-selected={mobilePane === pane}
              onClick={() => setMobilePane(pane as typeof mobilePane)}
              className={cn(
                "min-h-[40px] flex-1 rounded-[6px] text-xs font-medium capitalize",
                mobilePane === pane ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              {pane}
            </button>
          )
        )}
      </div>

      {/* Main responsive resizable 3-pane workspace */}
      <div
        ref={workspaceRef}
        className="flex min-h-0 flex-1 flex-col gap-2 pb-20 md:flex-row md:gap-0 md:overflow-hidden md:pb-0"
      >
        {/* Left: Problem panel */}
        <section
          style={{ "--pane-left": `${leftPct}%` } as React.CSSProperties}
          className={cn(
            "flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-[8px] border bg-card md:min-h-0 md:w-[var(--pane-left)] md:shrink-0",
            mobilePane !== "problem" ? "hidden md:flex" : "flex"
          )}
        >
          <div className="flex border-b bg-muted/30 p-1 text-xs" role="tablist">
            {(["description", "examples", "notes", "submissions"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={leftTab === tab}
                onClick={() => setLeftTab(tab)}
                className={cn(
                  "min-h-[34px] flex-1 rounded-[5px] px-2 font-medium capitalize",
                  leftTab === tab ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-left text-sm">
            {leftTab === "description" ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">{activeProblem.title}</h2>
                    <Badge variant="outline">{activeProblem.difficulty}</Badge>
                    <Badge variant="secondary">{activeProblem.category}</Badge>
                  </div>
                  {extraProblemHeader?.(activeProblem)}
                </div>

                <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                  {activeProblem.problemStatement}
                </p>

                {activeProblem.signature ? (
                  <div className="overflow-x-auto rounded-[6px] border bg-muted/30 p-2.5 font-mono text-xs">
                    {activeProblem.signature}
                  </div>
                ) : null}

                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Input format
                  </p>
                  <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                    {activeProblem.inputFormat}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Output format
                  </p>
                  <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                    {activeProblem.outputFormat}
                  </p>
                </div>

                {activeProblem.constraints.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Constraints
                    </p>
                    <ul className="list-disc space-y-1 pl-4 font-mono text-xs text-muted-foreground">
                      {activeProblem.constraints.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {extraLeftPanel?.(activeProblem)}
              </>
            ) : leftTab === "examples" ? (
              <div className="space-y-3">
                {activeProblem.examples.map((ex, idx) => (
                  <div key={idx} className="space-y-2 rounded-[8px] border bg-muted/20 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Example {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomInput(ex.input);
                          setShowCustomCaseTab(true);
                          setActiveCaseTab("custom");
                          setConsoleTab("testcases");
                          if (window.innerWidth < 768) setMobilePane("console");
                        }}
                        className="text-primary hover:underline"
                      >
                        Copy to custom input
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded bg-background p-2 font-mono">{ex.input}</pre>
                    <pre className="overflow-x-auto rounded bg-background p-2 font-mono">{ex.output}</pre>
                    {ex.explanation ? (
                      <p className="text-muted-foreground">{ex.explanation}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : leftTab === "notes" ? (
              <div className="space-y-4">
                {activeProblem.notes.length > 0 ? (
                  <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
                    {activeProblem.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                ) : null}

                {allowHints && activeProblem.hints.length > 0 ? (
                  <div className="space-y-2 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Graduated hints</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={activeState.hintsRevealed >= activeProblem.hints.length}
                        onClick={() =>
                          setStates((prev) => ({
                            ...prev,
                            [activeProblem.id]: {
                              ...activeState,
                              hintsRevealed: activeState.hintsRevealed + 1,
                            },
                          }))
                        }
                        className="gap-1"
                      >
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                        Reveal hint ({activeState.hintsRevealed}/{activeProblem.hints.length})
                      </Button>
                    </div>
                    {activeProblem.hints.slice(0, activeState.hintsRevealed).map((h, i) => (
                      <div key={i} className="rounded-[6px] border bg-warning/10 p-2.5 text-xs">
                        <strong>Hint {i + 1}:</strong> {h}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Hints are disabled in exam mode.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {activeState.submissions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No submissions yet.</p>
                ) : (
                  activeState.submissions.map((sub) => (
                    <div key={sub.id} className="rounded-[6px] border bg-muted/20 p-2.5 text-xs tabular-nums">
                      <div className="flex items-center justify-between font-medium">
                        <span>
                          {sub.payload.passedCount}/{sub.payload.totalCount} passed
                        </span>
                        <span>{sub.payload.weightedScorePct}%</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(sub.timestamp).toLocaleTimeString()} · {sub.language}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        {/* Drag handle: Problem | Center */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize problem panel"
          title="Drag to resize (double-click to reset)"
          onPointerDown={startDrag("left")}
          onDoubleClick={() => setLeftPct(30)}
          className={cn(
            "group hidden w-2.5 shrink-0 cursor-col-resize items-center justify-center md:flex",
            draggingHandle === "left" ? "bg-primary/15" : "hover:bg-primary/10"
          )}
        >
          <span
            className={cn(
              "h-10 w-[3px] rounded-full transition-colors",
              draggingHandle === "left" ? "bg-primary" : "bg-border group-hover:bg-primary/70"
            )}
          />
        </div>

        {/* Center: Editor + Console */}
        <section
          ref={centerPaneRef}
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:gap-0",
            mobilePane !== "code" && mobilePane !== "console" ? "hidden md:flex" : "flex"
          )}
        >
          <div
            className={cn(
              "flex min-h-[260px] flex-1 flex-col gap-2 overflow-hidden rounded-[8px] border bg-card p-2 md:min-h-0",
              mobilePane === "console" ? "hidden md:flex" : "flex"
            )}
          >
            <DynamicCodeEditor
              value={currentCode}
              language={activeState.language}
              fontSize={fontSize}
              readOnly={readOnlyEditor}
              onChange={(next) => updateCode(next)}
              onRunShortcut={() => void executeCode("run")}
              onSubmitShortcut={() => {
                if (!disableSubmit && !inFlight && online) setSubmitConfirmOpen(true);
              }}
              onFormatShortcut={handleFormatCode}
              onLargePaste={(chars) => {
                integrityRef.current.push({
                  type: "external_paste",
                  timestamp: new Date().toISOString(),
                  chars,
                });
              }}
              insertSignal={insertSignal}
            />

            {/* Mobile symbol toolbar */}
            <div className="flex gap-1 overflow-x-auto pb-0.5 md:hidden">
              <button
                type="button"
                disabled={readOnlyEditor}
                onClick={handleFormatCode}
                title="Format code"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[5px] border bg-muted/50 px-2.5 text-xs font-medium disabled:opacity-50"
              >
                <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Format
              </button>
              {MOBILE_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => updateCode(`${currentCode}${sym === "\t" ? "    " : sym}`)}
                  className="min-h-[36px] min-w-[36px] shrink-0 rounded-[5px] border bg-muted/50 px-2 font-mono text-xs"
                >
                  {sym === "\t" ? "Tab" : sym}
                </button>
              ))}
            </div>

            {/* Desktop action row */}
            <div className="hidden items-center justify-between gap-2 px-1 pt-1 md:flex">
              <span className="truncate text-[11px] text-muted-foreground">
                Ctrl/⌘+Enter Run · Ctrl/⌘+Shift+Enter Submit · Alt/⌥+Shift+F Format
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={readOnlyEditor}
                  onClick={handleFormatCode}
                  title="Auto-format code (Alt+Shift+F / Option+Shift+F)"
                  className="gap-1.5"
                >
                  <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Format
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={Boolean(inFlight) || !online}
                  onClick={() => void executeCode("run")}
                  className="gap-1.5"
                >
                  {inFlight === "run" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  Run
                </Button>
                <Button
                  size="sm"
                  disabled={Boolean(inFlight) || !online || disableSubmit}
                  title={disableSubmit ? disableSubmitReason : undefined}
                  onClick={() => setSubmitConfirmOpen(true)}
                  className="gap-1.5"
                >
                  {inFlight === "submit" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Submit
                </Button>
              </div>
            </div>
          </div>

          {/* Drag handle: Editor | Console */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize console height"
            title="Drag to resize (double-click to reset)"
            onPointerDown={startDrag("console")}
            onDoubleClick={() => setConsoleHeightPx(220)}
            className={cn(
              "group hidden h-2.5 shrink-0 cursor-row-resize items-center justify-center md:flex",
              draggingHandle === "console" ? "bg-primary/15" : "hover:bg-primary/10"
            )}
          >
            <span
              className={cn(
                "h-[3px] w-12 rounded-full transition-colors",
                draggingHandle === "console" ? "bg-primary" : "bg-border group-hover:bg-primary/70"
              )}
            />
          </div>

          {/* Console */}
          <div
            style={{ "--pane-console": `${consoleHeightPx}px` } as React.CSSProperties}
            className={cn(
              "flex h-56 shrink-0 flex-col overflow-hidden rounded-[8px] border bg-card md:h-[var(--pane-console)]",
              mobilePane === "code" ? "hidden md:flex" : "flex"
            )}
          >
            <div className="flex items-center justify-between border-b bg-muted/30 px-2 py-1 text-xs">
              <div className="flex gap-1" role="tablist">
                {(["testcases", "output", "results"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={consoleTab === tab}
                    onClick={() => setConsoleTab(tab)}
                    className={cn(
                      "rounded-[5px] px-2.5 py-1 font-medium capitalize",
                      consoleTab === tab ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              {activeState.lastRun ? (
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {activeState.lastRun.cached ? "Cached · " : ""}
                  {activeState.lastRun.provider}
                </span>
              ) : null}
            </div>

            <div className="flex-1 overflow-y-auto p-3 text-xs">
              {execError ? (
                <div className="rounded-[6px] border border-destructive/35 bg-destructive/10 p-2.5 text-destructive">
                  {execError}
                </div>
              ) : null}

              {consoleTab === "testcases" ? (
                <TestcasePanel
                  publicTests={activeProblem.publicTests}
                  lastRun={activeState.lastRun}
                  activeCaseTab={activeCaseTab}
                  setActiveCaseTab={setActiveCaseTab}
                  showCustomCaseTab={showCustomCaseTab}
                  setShowCustomCaseTab={setShowCustomCaseTab}
                  customInput={customInput}
                  setCustomInput={setCustomInput}
                />
              ) : consoleTab === "output" || consoleTab === "results" ? (
                activeState.lastRun ? (
                  activeState.lastRun.compileError ? (
                    <pre className="whitespace-pre-wrap rounded-[6px] border border-destructive/35 bg-destructive/10 p-2.5 font-mono text-xs text-destructive">
                      {activeState.lastRun.compileError}
                    </pre>
                  ) : (
                    <div className="space-y-2">
                      <p className="font-semibold tabular-nums">
                        Passed {activeState.lastRun.passedCount} of {activeState.lastRun.totalCount} ·{" "}
                        {activeState.lastRun.weightedScorePct}% ·{" "}
                        {activeState.lastRun.totalTimeMs}ms
                      </p>
                      {activeState.lastRun.results.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-[6px] border bg-muted/20 p-2 tabular-nums"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              {r.verdict === "Passed" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-destructive" />
                              )}
                              {r.isHidden ? `Hidden (${r.tag})` : `Public (${r.tag})`} — {r.verdict}
                            </span>
                            <span className="text-muted-foreground">{r.timeMs}ms</span>
                          </div>
                          {!r.isHidden && r.verdict !== "Passed" ? (
                            <div className="mt-1.5 grid gap-1 font-mono text-[11px] sm:grid-cols-2">
                              <div>
                                <span className="text-muted-foreground">Expected: </span>
                                {r.expectedOutput}
                              </div>
                              <div>
                                <span className="text-muted-foreground">Actual: </span>
                                {r.actualOutput}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ))}
                      {activeState.lastRun.customOutput ? (
                        <div className="rounded-[6px] border border-primary/30 bg-primary/5 p-2 font-mono text-[11px]">
                          <p className="font-sans font-semibold">Custom output ({activeState.lastRun.customOutput.verdict})</p>
                          <pre className="whitespace-pre-wrap">{activeState.lastRun.customOutput.stdout}</pre>
                        </div>
                      ) : null}
                    </div>
                  )
                ) : (
                  <p className="text-muted-foreground">Run or Submit code to inspect results.</p>
                )
              ) : null}
            </div>
          </div>
        </section>

        {/* Right: Assistant / Checklist pane (desktop lg+) */}
        {showAssistantPane ? (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize assistant panel"
              title="Drag to resize (double-click to reset)"
              onPointerDown={startDrag("right")}
              onDoubleClick={() => setRightPct(26)}
              className={cn(
                "group hidden w-2.5 shrink-0 cursor-col-resize items-center justify-center lg:flex",
                draggingHandle === "right" ? "bg-primary/15" : "hover:bg-primary/10"
              )}
            >
              <span
                className={cn(
                  "h-10 w-[3px] rounded-full transition-colors",
                  draggingHandle === "right" ? "bg-primary" : "bg-border group-hover:bg-primary/70"
                )}
              />
            </div>
            <aside
              style={{ "--pane-right": `${rightPct}%` } as React.CSSProperties}
              className={cn(
                "min-h-[420px] shrink-0 flex-col overflow-hidden rounded-[8px] border bg-card lg:min-h-0 lg:w-[var(--pane-right)]",
                mobilePane === "assistant" ? "flex md:hidden lg:flex" : "hidden lg:flex"
              )}
            >
              {assistantContent}
            </aside>
          </>
        ) : null}
      </div>

      {/* Mobile sticky Run/Submit bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card px-4 py-3 pb-safe md:hidden">
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="lg"
            className="flex-1"
            disabled={Boolean(inFlight) || !online}
            onClick={() => void executeCode("run")}
          >
            {inFlight === "run" ? "Running…" : "Run"}
          </Button>
          <Button
            size="lg"
            className="flex-1"
            disabled={Boolean(inFlight) || !online || disableSubmit}
            onClick={() => setSubmitConfirmOpen(true)}
          >
            {inFlight === "submit" ? "Submitting…" : "Submit"}
          </Button>
        </div>
      </div>

      <BottomSheet
        open={tabletAssistantOpen}
        title={assistantLabel}
        onClose={() => setTabletAssistantOpen(false)}
      >
        {assistantContent}
      </BottomSheet>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset to starter code?"
        description="Your edits for the current problem and language will be replaced."
        confirmLabel="Reset code"
        variant="destructive"
        onConfirm={() => {
          const starter =
            activeProblem.debugInfo?.buggyCode ??
            activeProblem.starterCode[activeState.language] ??
            "";
          updateCode(starter);
          setResetConfirmOpen(false);
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ConfirmDialog
        open={submitConfirmOpen}
        title="Submit solution?"
        description={`Runs ${activeProblem.publicTests.length} public and ${activeProblem.hiddenTestCount} hidden tests. Last submission counts.`}
        confirmLabel="Confirm submit"
        onConfirm={() => void executeCode("submit")}
        onCancel={() => setSubmitConfirmOpen(false)}
      />
    </div>
  );
}
