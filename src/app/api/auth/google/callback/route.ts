import { NextResponse } from "next/server";
import { safeCallback } from "@/lib/callback";
import { prisma } from "@/lib/db";
import { readCookie, requestOrigin, sessionCookie } from "@/lib/http";
import { createSession } from "@/lib/session";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = requestOrigin(req);
  const fail = () => NextResponse.redirect(new URL("/login?error=google", origin));
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const raw = readCookie(req, "roster_oauth");
  if (!code || !state || !raw || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return fail();
  let saved: { state?: string; callbackUrl?: string } = {};
  try {
    saved = JSON.parse(raw);
  } catch {
    return fail();
  }
  if (saved.state !== state) return fail();
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return fail();
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) return fail();
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  if (!profileRes.ok) return fail();
  const profile = (await profileRes.json()) as { id?: string; email?: string; verified_email?: boolean; name?: string; picture?: string };
  const email = (profile.email || "").toLowerCase();
  if (!email || profile.verified_email === false || !profile.id) return fail();
  const langCookie = readCookie(req, "roster_language");
  const language = langCookie === "en" ? "en" : langCookie === "fr" ? "fr" : "fr";
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        fullName: profile.name || "",
        image: profile.picture || null,
        googleId: profile.id,
        emailVerified: new Date(),
        language,
      },
    });
  } else if (!user.googleId) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { googleId: profile.id, emailVerified: user.emailVerified || new Date(), image: user.image || profile.picture || null },
    });
  }
  const token = await createSession(user.id);
  const res = NextResponse.redirect(new URL(safeCallback(saved.callbackUrl), origin));
  res.headers.append("Set-Cookie", sessionCookie(token));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.headers.append("Set-Cookie", `roster_oauth=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  return res;
}
