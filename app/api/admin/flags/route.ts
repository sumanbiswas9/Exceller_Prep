import { NextResponse } from "next/server";
import { z } from "zod";
import { ADMIN_SECURITY_HEADERS, getAuthorizedAdmin } from "@/lib/admin/auth";
import { setFeatureFlags } from "@/lib/infra/feature-flags";
import { isSameOrigin } from "@/lib/infra/ip";

export const runtime = "nodejs";

const flagsSchema = z.object({
  ai_generation: z.boolean().optional(),
  assistant: z.boolean().optional(),
  run: z.boolean().optional(),
  submit: z.boolean().optional(),
  speech_eval: z.boolean().optional(),
  writing_eval: z.boolean().optional(),
  maintenance: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const session = await getAuthorizedAdmin();
  if (!session) {
    return new NextResponse("Not Found", { status: 404, headers: ADMIN_SECURITY_HEADERS });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden origin." },
      { status: 403, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON." },
      { status: 400, headers: ADMIN_SECURITY_HEADERS }
    );
  }
  const parsed = flagsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid feature flag payload." },
      { status: 400, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  const next = await setFeatureFlags(parsed.data);
  return NextResponse.json({ flags: next }, { headers: ADMIN_SECURITY_HEADERS });
}
