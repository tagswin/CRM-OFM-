import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { teamIdOf } from "@/lib/user-public";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Non authentifié");
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "Choisissez un fichier");
  if (file.size > 10 * 1024 * 1024) return jsonError(400, "Le fichier dépasse 10 Mo.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const row = await prisma.privateFile.create({
    data: {
      name: file.name,
      mime: file.type || "application/octet-stream",
      size: file.size,
      bytes,
      createdById: user.id,
      teamId: teamIdOf(user),
    },
  });
  return NextResponse.json({ file_uri: row.id, file_name: row.name });
}
