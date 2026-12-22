import { NextResponse } from "next/server";
import { ADMIN_SECURITY_HEADERS, ADMIN_SESSION_COOKIE } from "@/lib/admin/auth";
import { isSameOrigin } from "@/lib/infra/ip";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden origin." },
      { status: 403, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: ADMIN_SECURITY_HEADERS }
  );
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
