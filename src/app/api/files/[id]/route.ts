import { readPrivateFile, signFile, verifyFile } from "@/lib/files";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { teamIdOf } from "@/lib/user-public";
import { NextResponse } from "next/server";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const { id } = await context.params;
  const file = await readPrivateFile(id);
  if (!file || file.teamId !== teamIdOf(user)) return jsonError(404, "Fichier introuvable");
  const body = await request.json().catch(() => ({}));
  const expires = Number(body.expires_in || 600);
  const { exp, sig } = signFile(id, expires);
  const origin = (process.env.APP_URL || new URL(request.url).origin).replace(/\/$/, "");
  return NextResponse.json({ url: `${origin}/api/files/${id}?exp=${exp}&sig=${sig}` });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const url = new URL(request.url);
  if (!verifyFile(id, url.searchParams.get("exp") || "", url.searchParams.get("sig") || "")) {
    return jsonError(403, "Lien expiré");
  }
  const file = await readPrivateFile(id);
  if (!file) return jsonError(404, "Fichier introuvable");
  return new NextResponse(file.bytes, {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.name)}"`,
    },
  });
}
