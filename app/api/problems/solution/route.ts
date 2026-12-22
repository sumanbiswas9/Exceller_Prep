import { NextResponse } from "next/server";
import { z } from "zod";
import { codingLanguageSchema } from "@/lib/coding/schema";
import { getFullProblemById } from "@/lib/coding/loader";

export const runtime = "nodejs";

const reqSchema = z.object({
  problemId: z.string().min(1),
  language: codingLanguageSchema.default("java"),
  submitted: z.boolean().refine((v) => v === true, "Solution unlocks only after submit or timeout."),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Submit or finish the attempt first to reveal solutions." },
      { status: 403 }
    );
  }

  const problem = getFullProblemById(parsed.data.problemId);
  if (!problem) {
    return NextResponse.json({ error: "Problem not found." }, { status: 404 });
  }

  return NextResponse.json({
    problemId: problem.id,
    title: problem.title,
    referenceSolution:
      problem.referenceSolution?.[parsed.data.language] ??
      problem.referenceSolution?.java ??
      "",
    explanation: problem.referenceExplanation ?? "",
    notes: problem.notes,
    complexityTarget: problem.complexityTarget ?? "",
  });
}
