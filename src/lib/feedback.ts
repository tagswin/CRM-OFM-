import type { User } from "@prisma/client";
import { prisma } from "./db";
import { teamIdOf } from "./user-public";

function serialize(row: {
  id: string;
  type: string;
  message: string;
  pagePath: string;
  teamId: string;
  createdById: string;
  createdBy: string;
  createdAt: Date;
}) {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    page_path: row.pagePath,
    team_id: row.teamId,
    created_by_id: row.createdById,
    created_by: row.createdBy,
    created_date: row.createdAt.toISOString(),
  };
}

export async function createFeedback(user: User, body: Record<string, unknown>) {
  const type = body.type === "bug" ? "bug" : body.type === "recommendation" ? "recommendation" : "";
  const message = String(body.message || "").trim();
  if (!type || !message || message.length > 2000) return { status: 400, body: { error: "La demande est invalide" } };
  const pagePath = String(body.page_path || "").slice(0, 500);
  const row = await prisma.feedback.create({
    data: {
      type,
      message,
      pagePath,
      teamId: teamIdOf(user),
      createdById: user.id,
      createdBy: user.email,
    },
  });
  return { status: 200, body: serialize(row) };
}

export async function listFeedback(user: User) {
  const rows = await prisma.feedback.findMany({
    where: { teamId: teamIdOf(user) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map(serialize);
}
