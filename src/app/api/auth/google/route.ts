import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { safeCallback } from "@/lib/callback";
import { requestOrigin } from "@/lib/http";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.redirect(new URL("/login?error=google", requestOrigin(req)));
  }
  const state = randomBytes(16).toString("hex");
  const callbackUrl = safeCallback(url.searchParams.get("callbackUrl"));
  const origin = requestOrigin(req);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.headers.append(
    "Set-Cookie",
    `roster_oauth=${encodeURIComponent(JSON.stringify({ state, callbackUrl }))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
  );
  return res;
}
