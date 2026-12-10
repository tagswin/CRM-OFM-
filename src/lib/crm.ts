import { canEdit } from "./access";
import { prisma } from "./db";
import { teamIdOf } from "./user-public";
import type { User } from "@prisma/client";

export const STAGES = ["Nouveau", "Contacté", "Répondu", "Appel réservé", "En négociation", "Signé", "Perdu"] as const;
const PLATFORMS = ["Instagram", "TikTok", "Autre"];

function accountFilter(accountId: string) {
  return accountId === "default" ? null : accountId;
}

function serializeLead(row: {
  id: string;
  handle: string;
  plateforme: string;
  nombreAbonnes: string;
  niche: string;
  stage: string;
  sortOrder: number;
  dateAjout: string;
  dateProchainSuivi: string | null;
  dateDernierContact: string | null;
  recruitmentAccountId: string | null;
  teamId: string;
  createdAt: Date;
}) {
  return {
    id: row.id,
    handle: row.handle,
    plateforme: row.plateforme,
    nombre_abonnes: row.nombreAbonnes,
    niche: row.niche,
    stage: row.stage,
    sort_order: row.sortOrder,
    date_ajout: row.dateAjout,
    date_prochain_suivi: row.dateProchainSuivi,
    date_dernier_contact: row.dateDernierContact,
    recruitment_account_id: row.recruitmentAccountId,
    team_id: row.teamId,
    created_at: row.createdAt.toISOString(),
  };
}

export async function crmLeadAccess(user: User, body: Record<string, unknown>) {
  if (!canEdit(user, "leads")) return { status: 403, body: { error: "Permission de gestion des leads requise." } };
  const teamId = teamIdOf(user);
  const action = String(body.action || "");
  if (action === "createAccount") {
    const name = String(body.name || "").trim();
    if (!name || name.length > 80) return { status: 400, body: { error: "Nom de compte requis (80 caractères maximum)." } };
    const row = await prisma.recruitmentAccount.create({ data: { name, teamId, createdById: user.id } });
    return { status: 200, body: { id: row.id, name: row.name, team_id: row.teamId } };
  }
  const accountId = String(body.account_id || "");
  if (!accountId) return { status: 400, body: { error: "Compte de recrutement requis. Rechargez la page puis sélectionnez votre compte." } };
  if (accountId !== "default") {
    const account = await prisma.recruitmentAccount.findFirst({ where: { id: accountId, teamId } });
    if (!account) return { status: 404, body: { error: "Compte de recrutement introuvable." } };
  }
  const recruitmentAccountId = accountFilter(accountId);
  const whereAccount = { teamId, recruitmentAccountId };

  if (action === "create") {
    const data = (body.data || {}) as Record<string, unknown>;
    const handle = String(data.handle || "").trim();
    if (!handle) return { status: 400, body: { error: "Handle requis." } };
    const stage = STAGES.includes(String(data.stage) as (typeof STAGES)[number]) ? String(data.stage) : "Nouveau";
    const row = await prisma.crmLead.create({
      data: {
        teamId,
        recruitmentAccountId,
        handle,
        plateforme: PLATFORMS.includes(String(data.plateforme)) ? String(data.plateforme) : "Instagram",
        nombreAbonnes: String(data.nombre_abonnes || ""),
        niche: String(data.niche || ""),
        stage,
        sortOrder: Number(data.sort_order || 0),
        dateAjout: String(data.date_ajout || ""),
        dateProchainSuivi: data.date_prochain_suivi ? String(data.date_prochain_suivi) : null,
        dateDernierContact: data.date_dernier_contact ? String(data.date_dernier_contact) : null,
        createdById: user.id,
      },
    });
    return { status: 200, body: serializeLead(row) };
  }

  if (action === "update") {
    const id = String(body.id || "");
    const lead = await prisma.crmLead.findFirst({ where: { id, ...whereAccount } });
    if (!lead) return { status: 404, body: { error: "Lead introuvable dans ce compte." } };
    const data = (body.data || {}) as Record<string, unknown>;
    const nextStage = data.stage && STAGES.includes(String(data.stage) as (typeof STAGES)[number]) ? String(data.stage) : lead.stage;
    const order = Array.isArray(body.order) ? body.order.map(String) : null;
    if (order) {
      const rows = await prisma.crmLead.findMany({ where: { id: { in: order }, ...whereAccount } });
      if (rows.length !== order.length || rows.some((row) => row.stage !== nextStage && row.id !== id)) {
        return { status: 400, body: { error: "Lead introuvable dans ce compte." } };
      }
      await prisma.$transaction(
        order.map((leadId, index) => prisma.crmLead.update({ where: { id: leadId }, data: { sortOrder: index, ...(leadId === id ? { stage: nextStage } : {}) } })),
      );
    }
    const updated = await prisma.crmLead.update({
      where: { id },
      data: {
        handle: data.handle !== undefined ? String(data.handle) : undefined,
        plateforme: data.plateforme !== undefined && PLATFORMS.includes(String(data.plateforme)) ? String(data.plateforme) : undefined,
        nombreAbonnes: data.nombre_abonnes !== undefined ? String(data.nombre_abonnes) : undefined,
        niche: data.niche !== undefined ? String(data.niche) : undefined,
        stage: nextStage,
        dateAjout: data.date_ajout !== undefined ? String(data.date_ajout) : undefined,
        dateProchainSuivi: data.date_prochain_suivi !== undefined ? (data.date_prochain_suivi ? String(data.date_prochain_suivi) : null) : undefined,
        dateDernierContact: data.date_dernier_contact !== undefined ? (data.date_dernier_contact ? String(data.date_dernier_contact) : null) : undefined,
      },
    });
    if (data.note) {
      await prisma.crmNote.create({
        data: { teamId, leadId: id, texte: String(data.note), type: String(data.note_type || "stage_change"), createdById: user.id },
      });
    }
    return { status: 200, body: serializeLead(updated) };
  }

  if (action === "delete") {
    const id = String(body.id || "");
    const lead = await prisma.crmLead.findFirst({ where: { id, ...whereAccount } });
    if (!lead) return { status: 404, body: { error: "Lead introuvable dans ce compte." } };
    await prisma.crmNote.deleteMany({ where: { leadId: id } });
    await prisma.crmLead.delete({ where: { id } });
    return { status: 200, body: { ok: true } };
  }

  if (action === "note") {
    const leadId = String(body.lead_id || "");
    const note = String(body.note || "").trim();
    if (!note) return { status: 400, body: { error: "Note vide." } };
    if (note.length > 5000) return { status: 400, body: { error: "5000 caractères maximum." } };
    const lead = await prisma.crmLead.findFirst({ where: { id: leadId, ...whereAccount } });
    if (!lead) return { status: 404, body: { error: "Lead introuvable dans ce compte." } };
    const row = await prisma.crmNote.create({ data: { teamId, leadId, texte: note, type: "note", createdById: user.id } });
    return { status: 200, body: { id: row.id, texte: row.texte, type: row.type, timestamp: row.createdAt.toISOString() } };
  }

  return { status: 400, body: { error: "Action inconnue." } };
}

export async function listRecruitmentAccounts(user: User) {
  const rows = await prisma.recruitmentAccount.findMany({ where: { teamId: teamIdOf(user) }, orderBy: { createdAt: "asc" } });
  return rows.map((row) => ({ id: row.id, name: row.name, team_id: row.teamId }));
}

export async function listPipeline(user: User, accountId: string, query: string, offset: number) {
  const teamId = teamIdOf(user);
  if (accountId !== "default") {
    const account = await prisma.recruitmentAccount.findFirst({ where: { id: accountId, teamId } });
    if (!account) return null;
  }
  const where = {
    teamId,
    recruitmentAccountId: accountFilter(accountId),
    ...(query
      ? { OR: [{ handle: { contains: query, mode: "insensitive" as const } }, { niche: { contains: query, mode: "insensitive" as const } }] }
      : {}),
  };
  const all = await prisma.crmLead.findMany({
    where: { teamId, recruitmentAccountId: accountFilter(accountId) },
    select: { id: true, stage: true, sortOrder: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const counts: Record<string, number> = {};
  const orders: Record<string, string[]> = {};
  for (const stage of STAGES) {
    counts[stage] = 0;
    orders[stage] = [];
  }
  for (const row of all) {
    counts[row.stage] = (counts[row.stage] || 0) + 1;
    (orders[row.stage] || (orders[row.stage] = [])).push(row.id);
  }
  const items = await prisma.crmLead.findMany({ where, orderBy: [{ stage: "asc" }, { sortOrder: "asc" }], skip: offset, take: 50 });
  return { items: items.map(serializeLead), counts, orders, total: all.length };
}

export async function recruitmentStats(user: User, accountId: string, today: string) {
  const teamId = teamIdOf(user);
  if (accountId !== "default") {
    const account = await prisma.recruitmentAccount.findFirst({ where: { id: accountId, teamId } });
    if (!account) return null;
  }
  const rows = await prisma.crmLead.findMany({ where: { teamId, recruitmentAccountId: accountFilter(accountId) } });
  const contacted = rows.filter((row) => row.stage !== "Nouveau");
  const signed = rows.filter((row) => row.stage === "Signé");
  const replied = rows.filter((row) => ["Répondu", "Appel réservé", "En négociation", "Signé"].includes(row.stage));
  const due = rows
    .filter((row) => row.dateProchainSuivi && row.dateProchainSuivi <= today && !["Nouveau", "Signé", "Perdu"].includes(row.stage))
    .sort((a, b) => (a.dateProchainSuivi || "").localeCompare(b.dateProchainSuivi || ""));
  const overdue = due.filter((row) => row.dateProchainSuivi && row.dateProchainSuivi < today);
  const oldest = overdue[0]?.dateProchainSuivi;
  const oldestDays = oldest ? Math.round((Date.parse(today) - Date.parse(oldest)) / 86400000) : 0;
  const fresh = rows.filter((row) => row.stage === "Nouveau").sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const stageCount = (stage: string) => rows.filter((row) => row.stage === stage).length;
  return {
    total: rows.length,
    contacted: contacted.length,
    signed: signed.length,
    response_rate: contacted.length ? Math.round((replied.length / contacted.length) * 100) : 0,
    due_count: due.length,
    overdue_count: overdue.length,
    oldest_overdue_days: oldestDays,
    contacted_today: rows.filter((row) => row.dateDernierContact === today).length,
    due: due.slice(0, 8).map(serializeLead),
    fresh: fresh.slice(0, 8).map(serializeLead),
    fresh_count: fresh.length,
    funnel: {
      Contacté: stageCount("Contacté"),
      Répondu: stageCount("Répondu"),
      "Appel réservé": stageCount("Appel réservé"),
      Signé: stageCount("Signé"),
    },
  };
}

export async function getCrmLead(user: User, id: string) {
  const row = await prisma.crmLead.findFirst({ where: { id, teamId: teamIdOf(user) } });
  if (!row) return null;
  return serializeLead(row);
}

export async function listNotes(user: User, leadId: string) {
  const lead = await prisma.crmLead.findFirst({ where: { id: leadId, teamId: teamIdOf(user) } });
  if (!lead) return null;
  const rows = await prisma.crmNote.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 100 });
  return rows.map((row) => ({ id: row.id, texte: row.texte, type: row.type, timestamp: row.createdAt.toISOString() }));
}
