import { canTeamRow } from "@/lib/access";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { teamIdOf, type PublicUser } from "@/lib/user-public";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

function serialize(row: {
  id: string;
  groupId: string;
  boardId: string;
  ancestorIds: unknown;
  type: string;
  eventType: string;
  message: string;
  fileUri: string | null;
  fileName: string | null;
  actorName: string;
  targetName: string;
  createdById: string;
  teamId: string;
  createdAt: Date;
}) {
  return {
    id: row.id,
    group_id: row.groupId,
    board_id: row.boardId,
    ancestor_ids: row.ancestorIds,
    type: row.type,
    event_type: row.eventType,
    message: row.message,
    file_uri: row.fileUri,
    file_name: row.fileName,
    actor_name: row.actorName,
    target_name: row.targetName,
    created_by_id: row.createdById,
    team_id: row.teamId,
    created_at: row.createdAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Non authentifié");
  const rows = await prisma.categoryActivity.findMany({
    where: { teamId: teamIdOf(user as unknown as PublicUser) },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return NextResponse.json({ items: rows.filter((row) => canTeamRow(user, row)).map(serialize) });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Non authentifié");
  const body = await request.json().catch(() => null);
  const groupId = String(body?.group_id || "");
  const group = await prisma.accountGroup.findFirst({ where: { id: groupId, teamId: teamIdOf(user) } });
  if (!group) return jsonError(404, "Élément introuvable");
  const type = body?.type === "file" ? "file" : "note";
  const all = await prisma.accountGroup.findMany({ where: { boardId: group.boardId }, select: { id: true, parentId: true } });
  const ids = [group.id];
  let current = group.parentId;
  while (current) {
    ids.push(current);
    current = all.find((row) => row.id === current)?.parentId || null;
  }
  const row = await prisma.categoryActivity.create({
    data: {
      groupId: group.id,
      boardId: group.boardId,
      ancestorIds: ids,
      type,
      message: String(body?.message || "").trim(),
      fileUri: body?.file_uri ? String(body.file_uri) : null,
      fileName: body?.file_name ? String(body.file_name) : null,
      actorName: String(body?.actor_name || ""),
      teamId: teamIdOf(user),
      createdById: user.id,
    },
  });
  return NextResponse.json(serialize(row));
}
