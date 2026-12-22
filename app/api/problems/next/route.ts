import { NextResponse } from "next/server";
import { CODING_CONFIG, type CodingMode } from "@/lib/coding/config";
import { getFullProblemById, getProblemIndex } from "@/lib/coding/loader";
import { sanitizeForClient } from "@/lib/coding/sanitize";
import { selectProblems } from "@/lib/coding/selection";
import { generateSeed } from "@/lib/prng";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const modeParam = url.searchParams.get("mode") ?? "problem-solving";
  const catalogOnly = url.searchParams.get("catalog") === "true";

  const index = getProblemIndex();

  if (catalogOnly) {
    const category = url.searchParams.get("category")?.toLowerCase();
    const company = url.searchParams.get("company")?.toLowerCase();
    const difficulty = url.searchParams.get("difficulty");
    const items = index.filter((p) => {
      if (category && p.category.toLowerCase() !== category) return false;
      if (company && p.company.toLowerCase() !== company) return false;
      if (difficulty && p.difficulty !== difficulty) return false;
      return true;
    });
    return NextResponse.json({
      total: items.length,
      executableCount: items.filter((p) => p.executable).length,
      items,
    });
  }

  const validMode =
    modeParam === "problem-solving" ||
    modeParam === "debugging" ||
    modeParam === "ai-assisted"
      ? (modeParam as CodingMode)
      : "problem-solving";

  const defaultCount =
    validMode === "problem-solving"
      ? CODING_CONFIG.problemSolving.problemCount
      : validMode === "debugging"
        ? CODING_CONFIG.debugging.problemCount
        : CODING_CONFIG.aiAssisted.defaultProblemCount;

  const countParam = Number(url.searchParams.get("count") ?? defaultCount);
  const count = Number.isFinite(countParam)
    ? Math.min(4, Math.max(1, Math.floor(countParam)))
    : defaultCount;

  const seedParam = Number(url.searchParams.get("seed") ?? "");
  const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : generateSeed();

  const difficultyRaw = url.searchParams.get("difficulty");
  const difficulty =
    difficultyRaw === "Easy" || difficultyRaw === "Medium" || difficultyRaw === "Hard"
      ? difficultyRaw
      : undefined;

  const excludeRaw = url.searchParams.get("excludeIds") ?? "";
  const excludeIds = excludeRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const selectedMeta = selectProblems(index, {
    mode: validMode,
    count,
    seed,
    category: url.searchParams.get("category") ?? undefined,
    company: url.searchParams.get("company") ?? undefined,
    difficulty,
    bugFamily: url.searchParams.get("bugFamily") ?? undefined,
    excludeIds,
  });

  const problems = selectedMeta
    .map((meta) => getFullProblemById(meta.id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((problem) =>
      sanitizeForClient(problem, {
        includeDebugBuggyCode: validMode === "debugging",
      })
    );

  return NextResponse.json({
    mode: validMode,
    seed,
    count: problems.length,
    problems,
  });
}

export const runtime = "nodejs";
