import { NextResponse } from "next/server";
import { z } from "zod";
import { getDebugSession } from "@/lib/coding/debug-store";

export const runtime = "nodejs";

const reqSchema = z.object({
  debugSessionId: z.string().min(1),
  bugIndex: z.number().int().min(0).default(0),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

/**
 * Deterministic 3-level hint ladder (zero AI calls). Never exposes fixedCode.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid hint request." }, { status: 400 });
  }

  const session = getDebugSession(parsed.data.debugSessionId);
  if (!session) {
    return NextResponse.json({ error: "Debug session expired." }, { status: 404 });
  }

  const bug = session.bugs[Math.min(parsed.data.bugIndex, session.bugs.length - 1)];
  if (!bug) {
    return NextResponse.json({ error: "No hint available." }, { status: 404 });
  }

  return NextResponse.json({
    level: parsed.data.level,
    hint: bug.hints[parsed.data.level - 1],
    totalBugs: session.bugs.length,
  });
}
