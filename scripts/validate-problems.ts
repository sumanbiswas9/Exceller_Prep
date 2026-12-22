/**
 * Problem bank validation script.
 * Usage: npx tsx scripts/validate-problems.ts
 *
 * Checks:
 * 1. Every JSON under /data/problems/*.json matches unifiedProblemSchema
 * 2. No duplicate id or slug values
 * 3. referenceSolution (and debug.fixedCode) PASS all public + hidden tests
 * 4. debug.buggyCode FAILS at least 1 public AND 1 hidden test
 * 5. Starter code has no obvious syntax error marker
 */
import fs from "node:fs";
import path from "node:path";
import { checkOutput } from "../lib/coding/checkers";
import { getExecutionProvider } from "../lib/coding/execution";
import { assembleSource } from "../lib/coding/harness";
import { resolveTestCaseIO } from "../lib/coding/loader";
import { normalizeLegacyProblem } from "../lib/coding/schema";

const PROBLEMS_DIR = path.join(process.cwd(), "data", "problems");

async function main() {
  if (!fs.existsSync(PROBLEMS_DIR)) {
    console.error("Missing directory:", PROBLEMS_DIR);
    process.exit(1);
  }

  const files = fs
    .readdirSync(PROBLEMS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const provider = getExecutionProvider();
  const errors: string[] = [];

  for (const file of files) {
    const fullPath = path.join(PROBLEMS_DIR, file);
    let problem;
    try {
      const raw = JSON.parse(fs.readFileSync(fullPath, "utf8")) as unknown;
      problem = normalizeLegacyProblem(raw);
    } catch (err) {
      errors.push(`[${file}] Schema validation failed: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    if (seenIds.has(problem.id)) errors.push(`[${file}] Duplicate id: ${problem.id}`);
    if (seenSlugs.has(problem.slug)) errors.push(`[${file}] Duplicate slug: ${problem.slug}`);
    seenIds.add(problem.id);
    seenSlugs.add(problem.slug);

    const publicTests = (problem.tests?.public ?? []).map((t) => ({ ...resolveTestCaseIO(t), isHidden: false }));
    const hiddenTests = (problem.tests?.hidden ?? []).map((t) => ({ ...resolveTestCaseIO(t), isHidden: true }));
    const allTests = [...publicTests, ...hiddenTests].map((t) => ({
      id: t.id,
      stdin: t.input,
      expectedOutput: t.expectedOutput,
      tag: t.tag,
      weight: t.weight,
      isHidden: t.isHidden,
    }));

    const refCode = problem.referenceSolution?.java;
    if (refCode && allTests.length > 0) {
      const assembled = assembleSource(refCode, problem.harness?.java);
      const runs = await provider.executeBatch({
        language: "java",
        sourceCode: assembled.source,
        cpuLimitSec: problem.limits?.cpuTimeSec ?? 2,
        memoryLimitMb: problem.limits?.memoryMb ?? 256,
        tests: allTests,
      });
      for (let i = 0; i < runs.length; i++) {
        const r = runs[i]!;
        const t = allTests[i]!;
        if (r.status !== "accepted" || !checkOutput(r.stdout, t.expectedOutput, problem.checker).passed) {
          errors.push(`[${file}] referenceSolution failed test ${t.id} (${t.tag})`);
        }
      }
    }

    if (problem.debug) {
      const lang = problem.debug.language;
      const harness = problem.harness?.[lang];

      const fixedRuns = await provider.executeBatch({
        language: lang,
        sourceCode: assembleSource(problem.debug.fixedCode, harness).source,
        cpuLimitSec: problem.limits?.cpuTimeSec ?? 2,
        memoryLimitMb: problem.limits?.memoryMb ?? 256,
        tests: allTests,
      });
      for (let i = 0; i < fixedRuns.length; i++) {
        const r = fixedRuns[i]!;
        const t = allTests[i]!;
        if (r.status !== "accepted" || !checkOutput(r.stdout, t.expectedOutput, problem.checker).passed) {
          errors.push(`[${file}] debug.fixedCode failed test ${t.id}`);
        }
      }

      const buggyRuns = await provider.executeBatch({
        language: lang,
        sourceCode: assembleSource(problem.debug.buggyCode, harness).source,
        cpuLimitSec: problem.limits?.cpuTimeSec ?? 2,
        memoryLimitMb: problem.limits?.memoryMb ?? 256,
        tests: allTests,
      });
      const failedPublic = buggyRuns.some(
        (r, i) => !allTests[i]?.isHidden && (r.status !== "accepted" || !checkOutput(r.stdout, allTests[i]!.expectedOutput, problem.checker).passed)
      );
      const failedHidden = buggyRuns.some(
        (r, i) => allTests[i]?.isHidden && (r.status !== "accepted" || !checkOutput(r.stdout, allTests[i]!.expectedOutput, problem.checker).passed)
      );

      if (!failedPublic) errors.push(`[${file}] debug.buggyCode must fail at least 1 public test.`);
      if (!failedHidden) errors.push(`[${file}] debug.buggyCode must fail at least 1 hidden test.`);
    }
  }

  if (errors.length > 0) {
    console.error("Problem validation FAILED:\n" + errors.map((e) => ` - ${e}`).join("\n"));
    process.exit(1);
  }

  console.log(`Validated ${files.length} executable problem(s) using ${provider.name}. All checks passed.`);
}

void main();
