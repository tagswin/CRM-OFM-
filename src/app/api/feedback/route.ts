import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { teamIdOf } from "@/lib/user";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await req.json().catch(() => ({}));
  const type = body.type === "bug" ? "bug" : body.type === "recommendation" ? "recommendation" : "";
  const message = String(body.message || "").trim();
  if (!type || !message || message.length > 2000) return jsonError(400, "La demande est invalide");
  const pagePath = String(body.page_path || "").slice(0, 500);
  const teamId = teamIdOf(user);
  const row = await prisma.feedback.create({
    data: {
      type,
      message,
      pagePath,
      teamId,
      createdById: user.id,
      createdBy: user.email,
    },
  });
  return NextResponse.json({
    id: row.id,
    type: row.type,
    message: row.message,
    page_path: row.pagePath,
    team_id: row.teamId,
    created_by_id: row.createdById,
    created_by: row.createdBy,
    created_date: row.createdAt.toISOString(),
  });
}
