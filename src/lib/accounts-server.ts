import type { Prisma, User } from "@prisma/client";
import { canEdit, canTeamRow } from "./access";
import {
  GROUP_COLORS,
  asColumns,
  asNameColumn,
  asOptions,
  asRecord,
  defaultColumns,
  defaultNameColumn,
} from "./account-shared";
import { prisma } from "./db";
import { displayName, teamIdOf } from "./user-public";

type Row = { id: string; teamId: string; createdById: string };

function visible<T extends Row>(user: User, rows: T[]) {
  return rows.filter((row) => canTeamRow(user, row));
}

function editor(user: User) {
  return canEdit(user, "comptes");
}

export async function listEntity(user: User, entity: string) {
  const teamId = teamIdOf(user);
  if (entity === "workspaces") {
    const rows = visible(user, await prisma.workspace.findMany({ orderBy: { createdAt: "asc" } }));
    return rows.map(serializeWorkspace);
  }
  if (entity === "boards") {
    const rows = visible(user, await prisma.accountBoard.findMany({ orderBy: { createdAt: "asc" } }));
    return rows.map(serializeBoard);
  }
  if (entity === "groups") {
    const rows = visible(user, await prisma.accountGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }));
    return rows.map(serializeGroup);
  }
  if (entity === "social-accounts") {
    const rows = visible(user, await prisma.socialAccount.findMany({ orderBy: { createdAt: "asc" } }));
    return rows.map(serializeAccount);
  }
  if (entity === "column-options") {
    const rows = await prisma.accountColumnOptions.findMany({ where: { OR: [{ teamId: user.id }, { teamId }] } });
    return rows.filter((row) => row.teamId === teamId || row.teamId === user.id).map(serializeOptions);
  }
  return null;
}

export async function ensureDefault(user: User) {
  const teamId = teamIdOf(user);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.workspace.findFirst({ where: { teamId } });
    if (existing) return { created: false };
    const again = await tx.workspace.findFirst({ where: { teamId } });
    if (again) return { created: false };
    const workspace = await tx.workspace.create({
      data: { name: "Espace principal", teamId, createdById: user.id },
    });
    await tx.accountBoard.create({
      data: { name: "Tableau principal", workspaceId: workspace.id, teamId, createdById: user.id },
    });
    await tx.accountColumnOptions.create({
      data: {
        columnName: "Statut",
        options: [
          { id: "demande", label: "Demandé", color: "amber" },
          { id: "coupe", label: "Coupé", color: "blue" },
          { id: "termine", label: "Terminé", color: "green" },
          { id: "cta_non", label: "CTA non effectué", color: "orange" },
          { id: "cta_prive", label: "CTA effectué - Privé", color: "blue" },
          { id: "banni", label: "Banni", color: "red" },
        ],
        teamId,
        createdById: user.id,
      },
    }).catch(() => undefined);
    return { created: true };
  });
}

export async function createEntity(user: User, entity: string, body: Record<string, unknown>) {
  if (!editor(user)) return { status: 403, body: { error: "Vous n'avez pas accès à cette action" } };
  const teamId = teamIdOf(user);
  if (entity === "workspaces") {
    const name = String(body.name || "").trim();
    if (!name) return { status: 400, body: { error: "Impossible de créer l'espace. Réessayez." } };
    const row = await prisma.workspace.create({ data: { name, teamId, createdById: user.id } });
    return { status: 200, body: serializeWorkspace(row) };
  }
  if (entity === "boards") {
    const name = String(body.name || "").trim();
    const workspaceId = String(body.workspace_id || "");
    const workspace = await prisma.workspace.findFirst({ where: { id: workspaceId, teamId } });
    if (!name || !workspace) return { status: 400, body: { error: "L'opération a échoué. Réessayez." } };
    const row = await prisma.accountBoard.create({ data: { name, workspaceId, teamId, createdById: user.id } });
    return { status: 200, body: serializeBoard(row) };
  }
  if (entity === "groups") {
    const name = String(body.name || "").trim();
    const boardId = String(body.board_id || "");
    const parentId = body.parent_id ? String(body.parent_id) : null;
    const board = await prisma.accountBoard.findFirst({ where: { id: boardId, teamId } });
    if (!name || !board) return { status: 400, body: { error: "Impossible de créer la catégorie. Réessayez." } };
    const parent = parentId ? await prisma.accountGroup.findFirst({ where: { id: parentId, boardId, teamId } }) : null;
    if (parentId && !parent) return { status: 400, body: { error: "Impossible de créer la catégorie. Réessayez." } };
    const siblings = await prisma.accountGroup.findMany({ where: { boardId, parentId } });
    let color = parent?.color || "red";
    if (!parent) {
      const roots = await prisma.accountGroup.findMany({ where: { boardId, parentId: null } });
      const used = new Set(roots.map((row) => row.color));
      const free = GROUP_COLORS.find((item) => !used.has(item));
      if (!free) return { status: 400, body: { error: "Toutes les couleurs sont déjà utilisées." } };
      color = free;
    }
    const sortOrder = siblings.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
    const row = await prisma.accountGroup.create({
      data: {
        name,
        workspaceId: board.workspaceId,
        boardId,
        parentId,
        color,
        sortOrder,
        columns: defaultColumns() as unknown as Prisma.InputJsonValue,
        categoryColumns: [] as unknown as Prisma.InputJsonValue,
        categoryFields: {} as unknown as Prisma.InputJsonValue,
        nameColumn: defaultNameColumn() as unknown as Prisma.InputJsonValue,
        teamId,
        createdById: user.id,
      },
    });
    const existing = await prisma.accountColumnOptions.findUnique({ where: { teamId_columnName: { teamId, columnName: "Statut" } } });
    if (!existing) {
      await prisma.accountColumnOptions.create({
        data: {
          columnName: "Statut",
          options: [
            { id: "demande", label: "Demandé", color: "amber" },
            { id: "coupe", label: "Coupé", color: "blue" },
            { id: "termine", label: "Terminé", color: "green" },
            { id: "cta_non", label: "CTA non effectué", color: "orange" },
            { id: "cta_prive", label: "CTA effectué - Privé", color: "blue" },
            { id: "banni", label: "Banni", color: "red" },
          ],
          teamId,
          createdById: user.id,
        },
      }).catch(() => undefined);
    }
    await logEvent(user, row, "category_added", `Catégorie « ${name} » ajoutée`, name);
    return { status: 200, body: serializeGroup(row) };
  }
  if (entity === "social-accounts") {
    const groupId = String(body.group_id || "");
    const group = await prisma.accountGroup.findFirst({ where: { id: groupId, teamId } });
    if (!group || !group.parentId) return { status: 400, body: { error: "Enregistrement impossible." } };
    const child = await prisma.accountGroup.findFirst({ where: { parentId: group.id } });
    if (child) return { status: 400, body: { error: "Enregistrement impossible." } };
    const handle = String(body.handle || "").replace(/^@+/, "").trim() || "Compte";
    const row = await prisma.socialAccount.create({
      data: {
        groupId,
        handle,
        managerId: body.manager_id ? String(body.manager_id) : null,
        values: asRecord(body.values) as Prisma.InputJsonValue,
        teamId,
        createdById: user.id,
      },
    });
    await logEvent(user, { id: group.id, boardId: group.boardId, parentId: group.parentId }, "account_added", `Compte ${handle} ajouté`, handle);
    return { status: 200, body: serializeAccount(row) };
  }
  if (entity === "column-options") {
    const columnName = String(body.column_name || "").trim();
    const options = asOptions(body.options);
    if (!columnName) return { status: 400, body: { error: "Chaque statut doit avoir un nom unique et non vide." } };
    const row = await prisma.accountColumnOptions.upsert({
      where: { teamId_columnName: { teamId, columnName } },
      create: { columnName, options: options as unknown as Prisma.InputJsonValue, teamId, createdById: user.id },
      update: { options: options as unknown as Prisma.InputJsonValue },
    });
    return { status: 200, body: serializeOptions(row) };
  }
  return { status: 404, body: { error: "Élément introuvable" } };
}

export async function updateEntity(user: User, entity: string, id: string, body: Record<string, unknown>) {
  const teamId = teamIdOf(user);
  if (entity === "social-accounts") return updateAccount(user, id, body);
  if (!editor(user)) return { status: 403, body: { error: "Vous n'avez pas accès à cette action" } };
  if (entity === "workspaces") {
    const row = await prisma.workspace.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    const name = String(body.name || "").trim();
    if (!name) return { status: 400, body: { error: "Renommage impossible. Réessayez." } };
    const updated = await prisma.workspace.update({ where: { id }, data: { name } });
    return { status: 200, body: serializeWorkspace(updated) };
  }
  if (entity === "boards") {
    const row = await prisma.accountBoard.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    const name = String(body.name || "").trim();
    if (!name) return { status: 400, body: { error: "L'opération a échoué. Réessayez." } };
    const updated = await prisma.accountBoard.update({ where: { id }, data: { name } });
    return { status: 200, body: serializeBoard(updated) };
  }
  if (entity === "groups") {
    const row = await prisma.accountGroup.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    const data: Prisma.AccountGroupUpdateInput = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return { status: 400, body: { error: "Renommage impossible. Réessayez." } };
      data.name = name;
    }
    if (typeof body.color === "string") data.color = body.color;
    if (typeof body.sort_order === "number") data.sortOrder = body.sort_order;
    if (body.columns) data.columns = asColumns(body.columns) as unknown as Prisma.InputJsonValue;
    if (body.category_columns) data.categoryColumns = asColumns(body.category_columns) as unknown as Prisma.InputJsonValue;
    if (body.category_fields) data.categoryFields = asRecord(body.category_fields) as Prisma.InputJsonValue;
    if (body.name_column) data.nameColumn = asNameColumn(body.name_column) as unknown as Prisma.InputJsonValue;
    const updated = await prisma.accountGroup.update({ where: { id }, data });
    if (typeof body.name === "string" && body.name.trim() !== row.name) {
      await logEvent(user, row, "category_updated", `Catégorie « ${body.name.trim()} » modifiée`, body.name.trim());
    } else if (typeof body.sort_order === "number" && body.sort_order !== row.sortOrder) {
      await logEvent(user, row, "category_moved", `Catégorie « ${row.name} » déplacée`, row.name);
    } else if (body.columns) {
      const before = asColumns(row.columns);
      const after = asColumns(body.columns);
      for (const column of after) {
        const prev = before.find((item) => item.id === column.id);
        if (prev && prev.name !== column.name) {
          await logEvent(user, row, "column_renamed", `Colonne « ${prev.name} » renommée en « ${column.name} »`, `${prev.name}→${column.name}`);
        }
      }
    }
    return { status: 200, body: serializeGroup(updated) };
  }
  if (entity === "column-options") {
    return createEntity(user, entity, { ...body, column_name: body.column_name });
  }
  return { status: 404, body: { error: "Élément introuvable" } };
}

async function updateAccount(user: User, id: string, body: Record<string, unknown>) {
  const teamId = teamIdOf(user);
  const row = await prisma.socialAccount.findFirst({ where: { id, teamId } });
  if (!row) return { status: 404, body: { error: "Élément introuvable" } };
  const group = await prisma.accountGroup.findFirst({ where: { id: row.groupId } });
  const columns = asColumns(group?.columns);
  const allowed = editor(user);
  const data: Prisma.SocialAccountUpdateInput = {};
  if (!allowed) {
    if (body.handle !== undefined || body.manager_id !== undefined) return { status: 403, body: { error: "Vous n'avez pas accès à cette action" } };
    if (body.values) {
      const next = asRecord(body.values);
      const current = asRecord(row.values);
      for (const key of Object.keys(next)) {
        const column = columns.find((item) => item.id === key);
        const nameColumn = key === "name";
        const type = nameColumn ? asNameColumn(group?.nameColumn).type : column?.type;
        const name = nameColumn ? "Accounts" : column?.name;
        if (type !== "text" || name === "Notes") {
          if (JSON.stringify(next[key]) !== JSON.stringify(current[key])) {
            return { status: 403, body: { error: "Vous n'avez pas accès à cette action" } };
          }
        }
      }
      data.values = { ...current, ...next } as Prisma.InputJsonValue;
    }
  } else {
    if (typeof body.handle === "string") data.handle = body.handle.replace(/^@+/, "").trim();
    if (body.manager_id !== undefined) data.managerId = body.manager_id ? String(body.manager_id) : null;
    if (body.values) data.values = { ...asRecord(row.values), ...asRecord(body.values) } as Prisma.InputJsonValue;
    if (body.group_id) data.groupId = String(body.group_id);
  }
  const updated = await prisma.socialAccount.update({ where: { id }, data });
  if (group) await logEvent(user, group, "account_updated", `Compte ${updated.handle} modifié`, updated.handle);
  return { status: 200, body: serializeAccount(updated) };
}

export async function deleteEntity(user: User, entity: string, id: string) {
  const teamId = teamIdOf(user);
  if (entity === "social-accounts") {
    const row = await prisma.socialAccount.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    await prisma.socialAccount.delete({ where: { id } });
    const group = await prisma.accountGroup.findFirst({ where: { id: row.groupId } });
    if (group) await logEvent(user, group, "account_deleted", `Compte ${row.handle} supprimé`, row.handle);
    return { status: 200, body: { ok: true } };
  }
  if (!editor(user)) return { status: 403, body: { error: "Vous n'avez pas accès à cette action" } };
  if (entity === "workspaces") {
    const row = await prisma.workspace.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    const boards = await prisma.accountBoard.findMany({ where: { workspaceId: id } });
    const boardIds = boards.map((board) => board.id);
    const groups = await prisma.accountGroup.findMany({ where: { boardId: { in: boardIds } } });
    await prisma.socialAccount.deleteMany({ where: { groupId: { in: groups.map((group) => group.id) } } });
    await prisma.accountGroup.deleteMany({ where: { boardId: { in: boardIds } } });
    await prisma.accountBoard.deleteMany({ where: { workspaceId: id } });
    await prisma.workspace.delete({ where: { id } });
    return { status: 200, body: { ok: true } };
  }
  if (entity === "boards") {
    const row = await prisma.accountBoard.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    const groups = await prisma.accountGroup.findMany({ where: { boardId: id } });
    await prisma.socialAccount.deleteMany({ where: { groupId: { in: groups.map((group) => group.id) } } });
    await prisma.accountGroup.deleteMany({ where: { boardId: id } });
    await prisma.accountBoard.delete({ where: { id } });
    return { status: 200, body: { ok: true } };
  }
  if (entity === "groups") {
    const row = await prisma.accountGroup.findFirst({ where: { id, teamId } });
    if (!row) return { status: 404, body: { error: "Élément introuvable" } };
    const all = await prisma.accountGroup.findMany({ where: { boardId: row.boardId } });
    const ids = collectDescendants(all.map((group) => ({ id: group.id, parentId: group.parentId })), id);
    await prisma.socialAccount.deleteMany({ where: { groupId: { in: ids } } });
    await prisma.accountGroup.deleteMany({ where: { id: { in: ids } } });
    await logEvent(user, row, "category_deleted", `Catégorie « ${row.name} » et son contenu supprimés`, row.name);
    return { status: 200, body: { ok: true } };
  }
  return { status: 404, body: { error: "Élément introuvable" } };
}

function collectDescendants(rows: { id: string; parentId: string | null }[], root: string) {
  const ids = [root];
  let added = true;
  while (added) {
    added = false;
    for (const row of rows) {
      if (row.parentId && ids.includes(row.parentId) && !ids.includes(row.id)) {
        ids.push(row.id);
        added = true;
      }
    }
  }
  return ids;
}

function serializeWorkspace(row: { id: string; name: string; teamId: string; createdById: string; createdAt: Date }) {
  return { id: row.id, name: row.name, team_id: row.teamId, created_by_id: row.createdById, created_at: row.createdAt.toISOString() };
}
function serializeBoard(row: { id: string; name: string; workspaceId: string; teamId: string; createdById: string; createdAt: Date }) {
  return { id: row.id, name: row.name, workspace_id: row.workspaceId, team_id: row.teamId, created_by_id: row.createdById, created_at: row.createdAt.toISOString() };
}
function serializeGroup(row: {
  id: string;
  name: string;
  workspaceId: string;
  boardId: string;
  parentId: string | null;
  color: string;
  sortOrder: number;
  columns: unknown;
  categoryColumns: unknown;
  categoryFields: unknown;
  nameColumn: unknown;
  teamId: string;
  createdById: string;
  createdAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    workspace_id: row.workspaceId,
    board_id: row.boardId,
    parent_id: row.parentId,
    color: row.color,
    sort_order: row.sortOrder,
    columns: asColumns(row.columns),
    category_columns: asColumns(row.categoryColumns),
    category_fields: asRecord(row.categoryFields),
    name_column: asNameColumn(row.nameColumn),
    team_id: row.teamId,
    created_by_id: row.createdById,
    created_at: row.createdAt.toISOString(),
  };
}
function serializeAccount(row: { id: string; groupId: string; handle: string; managerId: string | null; values: unknown; teamId: string; createdById: string; createdAt: Date }) {
  return {
    id: row.id,
    group_id: row.groupId,
    handle: row.handle,
    manager_id: row.managerId,
    values: asRecord(row.values),
    team_id: row.teamId,
    created_by_id: row.createdById,
    created_at: row.createdAt.toISOString(),
  };
}
export async function logEvent(
  user: User,
  group: { id: string; boardId: string; parentId: string | null },
  eventType: string,
  message: string,
  targetName = "",
) {
  const all = await prisma.accountGroup.findMany({ where: { boardId: group.boardId }, select: { id: true, parentId: true } });
  const ids = [group.id];
  let current = group.parentId;
  while (current) {
    ids.push(current);
    current = all.find((row) => row.id === current)?.parentId || null;
  }
  await prisma.categoryActivity.create({
    data: {
      groupId: group.id,
      boardId: group.boardId,
      ancestorIds: ids,
      type: "event",
      eventType,
      message,
      actorName: displayName(user),
      targetName,
      teamId: teamIdOf(user),
      createdById: user.id,
    },
  });
}

function serializeOptions(row: { id: string; columnName: string; options: unknown; teamId: string }) {
  return { id: row.id, column_name: row.columnName, options: asOptions(row.options), team_id: row.teamId };
}
