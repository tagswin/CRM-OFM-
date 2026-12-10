import type { User } from "@prisma/client";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { createEntity, deleteEntity, listEntity, updateEntity } from "./accounts-server";
import {
  createOwnCampaign,
  getOwnCampaign,
  listCampaignLeads,
  listCampaignPosts,
  listOwnCampaigns,
  pauseCampaign,
  sendCampaignLead,
  startCampaign,
} from "./campaign-api";
import { crmLeadAccess, getCrmLead, listNotes, listPipeline, listRecruitmentAccounts, recruitmentStats } from "./crm";
import { createFeedback, listFeedback } from "./feedback";
import { listPrivateFiles } from "./files";
import { userFromId } from "./session";
import { listTeamMembers } from "./team";
import { toPublicUser, updateProfile } from "./user";
import { todayPlus } from "@/components/recruitment/shared";

const idSchema = z.object({ id: z.string().min(1) });

function text(status: number, body: unknown): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(body) }],
    isError: status >= 400,
  };
}

function defined(input: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
}

async function actor(extra: { authInfo?: { extra?: Record<string, unknown> } }) {
  const userId = extra.authInfo?.extra?.userId;
  if (typeof userId !== "string") return null;
  return userFromId(userId);
}

function register<T extends z.ZodTypeAny>(
  server: McpServer,
  name: string,
  description: string,
  schema: T,
  run: (user: User, args: z.infer<T>) => Promise<{ status: number; body: unknown }>,
) {
  const inputSchema: z.ZodTypeAny = schema;
  server.registerTool(name, { description, inputSchema }, async (args, extra): Promise<CallToolResult> => {
    const user = await actor(extra as { authInfo?: { extra?: Record<string, unknown> } });
    if (!user) return text(401, { error: "Unauthorized" });
    try {
      const result = await run(user, args as z.infer<T>);
      return text(result.status, result.body);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Une erreur est survenue, réessayez";
      return text(500, { error: message });
    }
  });
}

async function listed(user: User, entity: string) {
  const rows = await listEntity(user, entity);
  if (!rows) return { status: 404, body: { error: "Élément introuvable" } };
  return { status: 200, body: { items: rows } };
}

async function one(user: User, entity: string, id: string) {
  const rows = await listEntity(user, entity);
  if (!rows) return { status: 404, body: { error: "Élément introuvable" } };
  const row = rows.find((item) => item.id === id);
  if (!row) return { status: 404, body: { error: "Élément introuvable" } };
  return { status: 200, body: row };
}

export function registerRosterTools(server: McpServer) {
  register(server, "whoami", "Return the Roster profile of the user who owns the API key, including team role and permissions.", z.object({}), async (user) => ({
    status: 200,
    body: { user: toPublicUser(user) },
  }));

  register(
    server,
    "update_profile",
    "Update the current user's nickname, language (fr or en), or popup state. Same fields as the account settings page.",
    z.object({
      nickname: z.string().max(80).optional(),
      language: z.enum(["fr", "en"]).optional(),
      popup_state: z.record(z.string(), z.unknown()).optional(),
    }),
    async (user, args) => ({ status: 200, body: { user: await updateProfile(user, args) } }),
  );

  register(server, "list_team_members", "List members of the current user's team, with role and section permissions.", z.object({}), async (user) => {
    const result = await listTeamMembers(user);
    return { status: result.status, body: result.body };
  });

  register(server, "list_workspaces", "List account workspaces visible to the current user.", z.object({}), (user) => listed(user, "workspaces"));
  register(server, "get_workspace", "Get one account workspace by id, if the current user can see it.", idSchema, (user, args) => one(user, "workspaces", args.id));
  register(
    server,
    "create_workspace",
    "Create an account workspace. Requires the comptes permission (or team admin).",
    z.object({ name: z.string().min(1) }),
    (user, args) => createEntity(user, "workspaces", { name: args.name }),
  );
  register(
    server,
    "update_workspace",
    "Rename an account workspace. Requires the comptes permission (or team admin).",
    z.object({ id: z.string().min(1), name: z.string().min(1) }),
    (user, args) => updateEntity(user, "workspaces", args.id, { name: args.name }),
  );

  register(server, "list_boards", "List account boards visible to the current user.", z.object({}), (user) => listed(user, "boards"));
  register(server, "get_board", "Get one account board by id.", idSchema, (user, args) => one(user, "boards", args.id));
  register(
    server,
    "create_board",
    "Create a board inside a workspace. Requires the comptes permission (or team admin).",
    z.object({ name: z.string().min(1), workspace_id: z.string().min(1) }),
    (user, args) => createEntity(user, "boards", { name: args.name, workspace_id: args.workspace_id }),
  );
  register(
    server,
    "update_board",
    "Rename an account board. Requires the comptes permission (or team admin).",
    z.object({ id: z.string().min(1), name: z.string().min(1) }),
    (user, args) => updateEntity(user, "boards", args.id, { name: args.name }),
  );

  register(server, "list_account_groups", "List account categories (groups) visible to the current user, including columns.", z.object({}), (user) => listed(user, "groups"));
  register(server, "get_account_group", "Get one account category by id.", idSchema, (user, args) => one(user, "groups", args.id));
  register(
    server,
    "create_account_group",
    "Create an account category on a board. parent_id sets a subcategory. Requires the comptes permission (or team admin).",
    z.object({ name: z.string().min(1), board_id: z.string().min(1), parent_id: z.string().optional() }),
    (user, args) => createEntity(user, "groups", defined(args)),
  );
  register(
    server,
    "update_account_group",
    "Update an account category name, color, order, or column definitions. Requires the comptes permission (or team admin).",
    z.object({
      id: z.string().min(1),
      name: z.string().optional(),
      color: z.string().optional(),
      sort_order: z.number().optional(),
      columns: z.array(z.record(z.string(), z.unknown())).optional(),
      category_columns: z.array(z.record(z.string(), z.unknown())).optional(),
      category_fields: z.record(z.string(), z.unknown()).optional(),
      name_column: z.record(z.string(), z.unknown()).optional(),
    }),
    (user, args) => updateEntity(user, "groups", args.id, defined(args)),
  );

  register(server, "list_social_accounts", "List social accounts on the account boards visible to the current user.", z.object({}), (user) => listed(user, "social-accounts"));
  register(server, "get_social_account", "Get one social account by id.", idSchema, (user, args) => one(user, "social-accounts", args.id));
  register(
    server,
    "create_social_account",
    "Add a social account to a leaf category. Requires the comptes permission (or team admin).",
    z.object({
      group_id: z.string().min(1),
      handle: z.string().min(1),
      manager_id: z.string().optional(),
      values: z.record(z.string(), z.unknown()).optional(),
    }),
    (user, args) => createEntity(user, "social-accounts", defined(args)),
  );
  register(
    server,
    "update_social_account",
    "Update a social account handle, manager, group, or cell values. Non-editors may only change text cells that are not Notes.",
    z.object({
      id: z.string().min(1),
      handle: z.string().optional(),
      manager_id: z.string().nullable().optional(),
      group_id: z.string().optional(),
      values: z.record(z.string(), z.unknown()).optional(),
    }),
    (user, args) => updateEntity(user, "social-accounts", args.id, defined(args)),
  );
  register(
    server,
    "delete_account_record",
    "Delete a workspace, board, category, or social account. Uses the same permission checks as the accounts UI.",
    z.object({ entity: z.enum(["workspaces", "boards", "groups", "social-accounts"]), id: z.string().min(1) }),
    (user, args) => deleteEntity(user, args.entity, args.id),
  );

  register(server, "list_column_options", "List shared status options for account columns.", z.object({}), (user) => listed(user, "column-options"));
  register(
    server,
    "set_column_options",
    "Create or replace the status options of an account column. Requires the comptes permission (or team admin).",
    z.object({
      column_name: z.string().min(1),
      options: z.array(z.object({ id: z.string(), label: z.string(), color: z.string() })),
    }),
    (user, args) => createEntity(user, "column-options", args),
  );

  register(
    server,
    "list_recruitment_accounts",
    "List recruitment accounts for the current team. The built-in account is not in this list: pass account_id \"default\" to CRM tools to use it.",
    z.object({}),
    async (user) => ({ status: 200, body: { items: await listRecruitmentAccounts(user) } }),
  );
  register(
    server,
    "create_recruitment_account",
    "Create a recruitment account. Requires the leads permission (or team admin).",
    z.object({ name: z.string().min(1).max(80) }),
    (user, args) => crmLeadAccess(user, { action: "createAccount", name: args.name }),
  );
  register(
    server,
    "list_crm_leads",
    "List CRM leads for a recruitment account. Use account_id \"default\" for the built-in account. Returns up to 50 leads plus stage counts.",
    z.object({ account_id: z.string().min(1), query: z.string().optional(), offset: z.number().int().min(0).optional() }),
    async (user, args) => {
      const data = await listPipeline(user, args.account_id, (args.query || "").trim(), args.offset || 0);
      if (!data) return { status: 404, body: { error: "Compte de recrutement introuvable." } };
      return { status: 200, body: data };
    },
  );
  register(server, "get_crm_lead", "Get one CRM lead in the current team by id.", idSchema, async (user, args) => {
    const lead = await getCrmLead(user, args.id);
    if (!lead) return { status: 404, body: { error: "Lead introuvable dans ce compte." } };
    return { status: 200, body: lead };
  });
  register(
    server,
    "create_crm_lead",
    "Create a CRM lead. Requires the leads permission (or team admin). account_id \"default\" is the built-in account.",
    z.object({
      account_id: z.string().min(1),
      handle: z.string().min(1),
      plateforme: z.enum(["Instagram", "TikTok", "Autre"]).optional(),
      nombre_abonnes: z.string().optional(),
      niche: z.string().optional(),
      stage: z.enum(["Nouveau", "Contacté", "Répondu", "Appel réservé", "En négociation", "Signé", "Perdu"]).optional(),
      date_ajout: z.string().optional(),
      date_prochain_suivi: z.string().optional(),
      date_dernier_contact: z.string().optional(),
    }),
    (user, args) => crmLeadAccess(user, { action: "create", account_id: args.account_id, data: defined(args) }),
  );
  register(
    server,
    "update_crm_lead",
    "Update a CRM lead in a recruitment account. Requires the leads permission (or team admin).",
    z.object({
      account_id: z.string().min(1),
      id: z.string().min(1),
      handle: z.string().optional(),
      plateforme: z.enum(["Instagram", "TikTok", "Autre"]).optional(),
      nombre_abonnes: z.string().optional(),
      niche: z.string().optional(),
      stage: z.enum(["Nouveau", "Contacté", "Répondu", "Appel réservé", "En négociation", "Signé", "Perdu"]).optional(),
      date_ajout: z.string().optional(),
      date_prochain_suivi: z.string().nullable().optional(),
      date_dernier_contact: z.string().nullable().optional(),
      note: z.string().optional(),
      note_type: z.string().optional(),
    }),
    (user, args) => crmLeadAccess(user, { action: "update", account_id: args.account_id, id: args.id, data: defined(args) }),
  );
  register(
    server,
    "delete_crm_lead",
    "Delete a CRM lead and its notes. Requires the leads permission (or team admin).",
    z.object({ account_id: z.string().min(1), id: z.string().min(1) }),
    (user, args) => crmLeadAccess(user, { action: "delete", account_id: args.account_id, id: args.id }),
  );
  register(
    server,
    "list_crm_notes",
    "List notes on a CRM lead in the current team.",
    z.object({ lead_id: z.string().min(1) }),
    async (user, args) => {
      const items = await listNotes(user, args.lead_id);
      if (!items) return { status: 404, body: { error: "Lead introuvable dans ce compte." } };
      return { status: 200, body: { items } };
    },
  );
  register(
    server,
    "add_crm_note",
    "Add a note on a CRM lead. Requires the leads permission (or team admin). Maximum 5000 characters.",
    z.object({ account_id: z.string().min(1), lead_id: z.string().min(1), note: z.string().min(1).max(5000) }),
    (user, args) => crmLeadAccess(user, { action: "note", account_id: args.account_id, lead_id: args.lead_id, note: args.note }),
  );
  register(
    server,
    "recruitment_stats",
    "Recruitment dashboard counts for one account. today is YYYY-MM-DD; omit it to use the server date.",
    z.object({ account_id: z.string().min(1), today: z.string().optional() }),
    async (user, args) => {
      const data = await recruitmentStats(user, args.account_id, args.today || todayPlus(0));
      if (!data) return { status: 404, body: { error: "Compte de recrutement introuvable." } };
      return { status: 200, body: data };
    },
  );

  register(server, "list_campaigns", "List the current user's campaigns, newest first (up to 50). Campaigns are visible only to their creator.", z.object({}), async (user) => ({
    status: 200,
    body: { items: await listOwnCampaigns(user) },
  }));
  register(server, "get_campaign", "Get one campaign created by the current user.", idSchema, async (user, args) => {
    const campaign = await getOwnCampaign(user, args.id);
    if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
    return { status: 200, body: campaign };
  });
  register(
    server,
    "create_campaign",
    "Create a draft campaign owned by the current user. sources are Instagram handles. recruitment_account_id defaults to \"default\".",
    z.object({
      name: z.string().min(1),
      sources: z.array(z.string().min(1)).min(1),
      recruitment_account_id: z.string().optional(),
      target_leads: z.number().int().optional(),
      min_followers: z.number().int().optional(),
      max_followers: z.number().int().optional(),
      active_only: z.boolean().optional(),
      adult_only: z.boolean().optional(),
      auto_expand: z.boolean().optional(),
    }),
    (user, args) => createOwnCampaign(user, args),
  );
  register(
    server,
    "start_campaign",
    "Start a draft, finished, or failed campaign owned by the current user. Requires APIFY_TOKEN on the server. A campaign already in progress is rejected.",
    z.object({ campaign_id: z.string().min(1) }),
    (user, args) => startCampaign(user, { campaign_id: args.campaign_id }, new Request(process.env.APP_URL || "http://localhost:3000")),
  );
  register(
    server,
    "pause_campaign",
    "Stop a running campaign owned by the current user by returning it to draft and clearing its Apify run. The daily engine no longer advances it. Source accounts are kept. Start it again to run the following stage from the beginning.",
    z.object({ campaign_id: z.string().min(1) }),
    (user, args) => pauseCampaign(user, { campaign_id: args.campaign_id }),
  );
  register(
    server,
    "list_campaign_leads",
    "List kept, not-yet-managed leads of a campaign owned by the current user.",
    z.object({ campaign_id: z.string().min(1) }),
    (user, args) => listCampaignLeads(user, args.campaign_id),
  );
  register(
    server,
    "list_campaign_posts",
    "List up to 20 stored posts for a lead in a campaign owned by the current user.",
    z.object({ campaign_id: z.string().min(1), lead_id: z.string().min(1) }),
    (user, args) => listCampaignPosts(user, args.campaign_id, args.lead_id),
  );
  register(
    server,
    "send_campaign_lead_to_crm",
    "Copy a kept campaign lead into the campaign's recruitment pipeline and mark it as managed. Requires the leads permission (or team admin).",
    z.object({ campaign_id: z.string().min(1), lead_id: z.string().min(1) }),
    (user, args) => sendCampaignLead(user, args.campaign_id, args.lead_id),
  );

  register(
    server,
    "list_files",
    "List private files of the current team (name, type, size). File bytes are not included.",
    z.object({}),
    async (user) => ({ status: 200, body: { items: await listPrivateFiles(user) } }),
  );
  register(server, "list_feedback", "List the latest feedback items of the current team.", z.object({}), async (user) => ({
    status: 200,
    body: { items: await listFeedback(user) },
  }));
  register(
    server,
    "create_feedback",
    "Save a bug report or a recommendation for the current user. message is at most 2000 characters. This does not call the external feedback sync.",
    z.object({
      type: z.enum(["bug", "recommendation"]),
      message: z.string().min(1).max(2000),
      page_path: z.string().max(500).optional(),
    }),
    (user, args) => createFeedback(user, args),
  );
}
