import { randomBytes, randomInt } from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, clearSessionCookie, jsonError, rateLimit, requestOrigin, sessionCookie } from "@/lib/http";
import { sendMail } from "@/lib/mailer";
import { hashPassword, isValidEmail, verifyPassword } from "@/lib/passwords";
import { createSession, destroySession, userFromRequest } from "@/lib/session";
import { toPublicUser } from "@/lib/user";

type Ctx = { params: Promise<{ action: string }> };

function sixDigits() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function languageOf(value: unknown): "fr" | "en" {
  return value === "en" ? "en" : "fr";
}

export async function GET(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  if (action === "providers") {
    return NextResponse.json({ google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) });
  }
  if (action === "me") {
    const user = await userFromRequest(req);
    return NextResponse.json({ user: user ? toPublicUser(user) : null });
  }
  return jsonError(404, "Élément introuvable");
}

export async function POST(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  if (!rateLimit(`auth:${clientIp(req)}:${action}`, action === "login" ? 20 : 30)) {
    return jsonError(429, "Trop de demandes, veuillez patienter");
  }
  try {
    if (action === "signup") return await signup(req);
    if (action === "verify") return await verify(req);
    if (action === "login") return await login(req);
    if (action === "logout") return await logout(req);
    if (action === "forgot") return await forgot(req);
    if (action === "reset") return await reset(req);
    return jsonError(404, "Élément introuvable");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Une erreur est survenue, réessayez";
    return jsonError(500, message);
  }
}

async function signup(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const fullName = String(body.full_name || "").trim().slice(0, 120);
  const language = languageOf(body.language);
  if (!isValidEmail(email)) return jsonError(400, "Saisissez une adresse email valide.");
  if (password.length < 8) return jsonError(400, "Le mot de passe doit contenir au moins 8 caractères.");
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return jsonError(400, "Cette adresse email est déjà utilisée.");
  const code = sixDigits();
  const passwordHash = await hashPassword(password);
  await prisma.verificationCode.deleteMany({ where: { email, type: "signup" } });
  await prisma.verificationCode.create({
    data: {
      email,
      code,
      type: "signup",
      payload: { passwordHash, fullName, language },
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });
  const subject = language === "en" ? "Your Roster code" : "Votre code Roster";
  const text = language === "en" ? `Your verification code is ${code}. It expires in 15 minutes.` : `Votre code de vérification est ${code}. Il expire dans 15 minutes.`;
  await sendMail({ to: email, subject, text });
  return NextResponse.json({ ok: true });
}

async function verify(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").trim();
  const row = await prisma.verificationCode.findFirst({
    where: { email, type: "signup", code },
    orderBy: { createdAt: "desc" },
  });
  if (!row || row.expiresAt.getTime() < Date.now()) return jsonError(400, "Code incorrect ou expiré.");
  const payload = (row.payload || {}) as { passwordHash?: string; fullName?: string; language?: string };
  if (!payload.passwordHash) return jsonError(400, "Code incorrect ou expiré.");
  const taken = await prisma.user.findUnique({ where: { email } });
  if (taken) return jsonError(400, "Cette adresse email est déjà utilisée.");
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: payload.passwordHash,
      fullName: payload.fullName || "",
      language: payload.language === "en" ? "en" : "fr",
      emailVerified: new Date(),
    },
  });
  await prisma.verificationCode.deleteMany({ where: { email, type: "signup" } });
  const token = await createSession(user.id);
  const res = NextResponse.json({ ok: true, user: toPublicUser(user) });
  res.headers.append("Set-Cookie", sessionCookie(token));
  return res;
}

async function login(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return jsonError(400, "Email ou mot de passe incorrect.");
  }
  if (!user.emailVerified && !user.googleId) return jsonError(400, "Veuillez vérifier votre adresse email.");
  const token = await createSession(user.id);
  const res = NextResponse.json({ ok: true, user: toPublicUser(user) });
  res.headers.append("Set-Cookie", sessionCookie(token));
  return res;
}

async function logout(req: Request) {
  const user = await userFromRequest(req);
  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|; )roster_session=([^;]+)/);
  if (match) await destroySession(decodeURIComponent(match[1] || ""));
  void user;
  const res = NextResponse.json({ ok: true });
  res.headers.append("Set-Cookie", clearSessionCookie());
  return res;
}

async function forgot(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const language = languageOf(body.language);
  if (!isValidEmail(email)) return jsonError(400, "Saisissez une adresse email valide.");
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const token = randomBytes(32).toString("hex");
    await prisma.verificationCode.deleteMany({ where: { email, type: "reset" } });
    await prisma.verificationCode.create({
      data: { email, code: token, type: "reset", payload: { userId: user.id }, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
    });
    const link = `${requestOrigin(req)}/reset-password?token=${token}`;
    const lang = user.language === "en" || language === "en" ? "en" : "fr";
    const subject = lang === "en" ? "Reset your Roster password" : "Réinitialisation de votre mot de passe Roster";
    const text = lang === "en" ? `Reset your password: ${link}\nThis link expires in one hour.` : `Réinitialisez votre mot de passe : ${link}\nCe lien expire dans une heure.`;
    await sendMail({ to: email, subject, text });
  }
  return NextResponse.json({ ok: true });
}

async function reset(req: Request) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "");
  const password = String(body.password || "");
  if (password.length < 8) return jsonError(400, "Le mot de passe doit contenir au moins 8 caractères.");
  const row = token ? await prisma.verificationCode.findFirst({ where: { code: token, type: "reset" } }) : null;
  if (!row || row.expiresAt.getTime() < Date.now()) return jsonError(400, "Lien de réinitialisation invalide ou expiré.");
  const passwordHash = await hashPassword(password);
  await prisma.user.update({ where: { email: row.email }, data: { passwordHash } });
  await prisma.verificationCode.delete({ where: { id: row.id } });
  return NextResponse.json({ ok: true });
}
