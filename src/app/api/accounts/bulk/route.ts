import { canEdit } from "@/lib/access";
import { logEvent } from "@/lib/accounts-server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { teamIdOf } from "@/lib/user-public";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Non authentifié");
  if (!canEdit(user, "comptes")) return jsonError(403, "Vous n'avez pas accès à cette action");
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? body.ids.map(String) : [];
  const accounts = await prisma.socialAccount.findMany({ where: { id: { in: ids }, teamId: teamIdOf(user) } });
  const groups = await prisma.accountGroup.findMany({ where: { teamId: teamIdOf(user) } });
  const byGroup = new Map<string, typeof accounts>();
  for (const account of accounts) {
    const list = byGroup.get(account.groupId) || [];
    list.push(account);
    byGroup.set(account.groupId, list);
  }
  if (body?.action === "delete") {
    await prisma.socialAccount.deleteMany({ where: { id: { in: accounts.map((account) => account.id) } } });
    for (const [groupId, rows] of byGroup) {
      const group = groups.find((item) => item.id === groupId);
      if (!group) continue;
      const n = rows.length;
      await logEvent(user, group, "accounts_deleted", n > 1 ? `${n} comptes supprimés` : "1 compte supprimé", String(n));
    }
    return NextResponse.json({ ok: true });
  }
  if (body?.action === "manager") {
    await prisma.socialAccount.updateMany({
      where: { id: { in: accounts.map((account) => account.id) } },
      data: { managerId: body.manager_id ? String(body.manager_id) : null },
    });
  }
  if (body?.action === "color" && body.column_id && body.color) {
    for (const account of accounts) {
      const values = (account.values && typeof account.values === "object" ? account.values : {}) as Record<string, unknown>;
      const cell = (values[String(body.column_id)] && typeof values[String(body.column_id)] === "object" ? values[String(body.column_id)] : {}) as Record<string, unknown>;
      values[String(body.column_id)] = { ...cell, color: String(body.color) };
      await prisma.socialAccount.update({ where: { id: account.id }, data: { values: values as object } });
    }
    for (const [groupId, rows] of byGroup) {
      const group = groups.find((item) => item.id === groupId);
      if (!group) continue;
      await logEvent(user, group, "tag_color", `Couleur du tag « ${body.column_name || ""} » modifiée pour ${rows.length} comptes`, `${body.column_name || ""}→${rows.length}`);
    }
  }
  return NextResponse.json({ ok: true });
}
