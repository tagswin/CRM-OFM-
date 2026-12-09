import { readPrivateFile, verifyFile } from "@/lib/files";
import { jsonError } from "@/lib/http";
import { NextResponse } from "next/server";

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
