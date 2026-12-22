import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/app-meta";

export const runtime = "nodejs";

/** Liveness probe — exposes no secrets or internal topology. */
export async function GET() {
  return NextResponse.json(
    { status: "ok", version: APP_VERSION, ts: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
