"use client";

import { Check, GripVertical, MoreHorizontal, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { canEdit } from "@/lib/access";
import {
  COLOR_BG,
  COLOR_BORDER,
  COLOR_TEXT,
  DEFAULT_STATUSES,
  GROUP_COLORS,
  TAG_COLORS,
  asOptions,
  isLockedColumn,
  linkCell,
  normalizeLink,
  textCell,
  type ColumnDef,
  type ColumnType,
  type NameColumn,
  type StatusOption,
} from "@/lib/account-shared";
import { api } from "@/lib/api";
import { formatDateTime, type Lang } from "@/lib/i18n";
import { useCurrentUser } from "@/components/app-shell";
import { ManagerSelect } from "@/components/manager-select";
import { useI18n } from "@/components/providers";
import { useTeam } from "@/components/team-context";
import { Dialog } from "@/components/ui";
import { ActivityButton, ActivityPanel, BoardToolbar, SelectionBar, accountVisible, isFiltering, loadHide, saveHide, type HideState } from "@/components/accounts/board-ui";

type Workspace = { id: string; name: string; created_at: string };
type Board = { id: string; name: string; workspace_id: string; created_at: string };
type Group = {
  id: string;
  name: string;
  workspace_id: string;
  board_id: string;
  parent_id: string | null;
  color: string;
  sort_order: number;
  columns: ColumnDef[];
  category_columns: ColumnDef[];
  category_fields: Record<string, unknown>;
  name_column: NameColumn;
  created_at: string;
};
type Account = { id: string; group_id: string; handle: string; manager_id: string | null; values: Record<string, unknown>; created_at: string };
type OptRow = { id: string; column_name: string; options: StatusOption[] };

const KNOWN = new Set(["Espace principal", "Tableau principal", "Statut", "Lien", "Notes", "Demandé", "Coupé", "Terminé", "CTA non effectué", "CTA effectué - Privé", "Banni", "Catégories", "Accounts"]);

export function AccountsPage() {
  const { t, lang } = useI18n();
  const user = useCurrentUser();
  const { members } = useTeam();
  const editable = user ? canEdit({ id: user.id, team_id: user.team_id, team_role: user.team_role, perms: user.perms }, "comptes") : false;
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [options, setOptions] = useState<OptRow[]>([]);
  const [wsId, setWsId] = useState<string | null>(null);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [barOpen, setBarOpen] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Record<string, unknown> | null>(null);
  const [search, setSearch] = useState("");
  const [managerFilter, setManagerFilter] = useState<string[]>([]);
  const [hide, setHide] = useState<HideState>({ groups: [], categories: [], tags: [], managers: [] });
  const [selected, setSelected] = useState<string[]>([]);
  const [activityGroup, setActivityGroup] = useState<Group | null>(null);
  const show = useCallback((key: string, err: unknown, fallback: string) => {
    setError(`${key}:${err instanceof Error && err.message ? t(err.message) : t(fallback)}`);
  }, [t]);

  const refresh = useCallback(async () => {
    const [w, b, g, a, o] = await Promise.all([
      api<{ items: Workspace[] }>("/api/accounts/workspaces"),
      api<{ items: Board[] }>("/api/accounts/boards"),
      api<{ items: Group[] }>("/api/accounts/groups"),
      api<{ items: Account[] }>("/api/accounts/social-accounts"),
      api<{ items: OptRow[] }>("/api/accounts/column-options"),
    ]);
    if (w.items.length === 0) {
      await api("/api/accounts/ensure", { body: {} });
      return refresh();
    }
    setWorkspaces(w.items);
    setBoards(b.items);
    setGroups(g.items);
    setAccounts(a.items);
    setOptions(o.items);
    return { workspaces: w.items, boards: b.items };
  }, []);

  useEffect(() => {
    refresh()
      .then((data) => {
        if (!data) return;
        const savedWs = localStorage.getItem("roster_accounts_ws");
        const savedBoard = localStorage.getItem("roster_accounts_board");
        const ws = data.workspaces.find((item) => item.id === savedWs) || data.workspaces[0];
        setWsId(ws?.id || null);
        const board = data.boards.find((item) => item.id === savedBoard && item.workspace_id === ws?.id);
        setBoardId(board?.id || null);
        try {
          setCollapsed(JSON.parse(localStorage.getItem("roster_accounts_collapsed") || "{}"));
        } catch {
          setCollapsed({});
        }
        setHide(loadHide());
      })
      .catch((err) => show("load", err, "Erreur réseau"));
  }, [refresh, show]);

  useEffect(() => {
    if (wsId) localStorage.setItem("roster_accounts_ws", wsId);
    localStorage.setItem("roster_accounts_board", boardId || "");
    setSearch("");
    setManagerFilter([]);
    setSelected([]);
  }, [wsId, boardId]);

  function label(name: string) {
    return KNOWN.has(name) ? t(name) : name;
  }
  function countText(n: number) {
    return n === 1 ? t("1 compte") : t("{n} comptes", { n });
  }
  function catText(n: number) {
    return n === 1 ? t("1 catégorie") : t("{n} catégories", { n });
  }

  const filtering = isFiltering(search, managerFilter, hide);
  const visibleAccountIds = accounts
    .filter((account) => accountVisible(account, groups.find((group) => group.id === account.group_id), search, managerFilter, hide))
    .map((account) => account.id);
  function groupKept(group: Group): boolean {
    if (hide.groups.includes(group.id)) return false;
    let parent = group.parent_id;
    while (parent) {
      if (hide.groups.includes(parent)) return false;
      parent = groups.find((item) => item.id === parent)?.parent_id || null;
    }
    if (hide.categories.includes(group.id)) return false;
    if (!filtering) return true;
    const query = search.trim().toLowerCase();
    const tree = [group, ...descendants(group.id)];
    return tree.some((item) => {
      if (hide.categories.includes(item.id)) return false;
      if (query && item.name.toLowerCase().includes(query)) return true;
      return accounts.some((account) => account.group_id === item.id && visibleAccountIds.includes(account.id));
    });
  }

  const workspace = workspaces.find((item) => item.id === wsId) || null;
  const board = boards.find((item) => item.id === boardId) || null;
  const wsBoards = boards.filter((item) => item.workspace_id === wsId);

  function descendants(id: string): Group[] {
    const children = groups.filter((group) => group.parent_id === id);
    return children.flatMap((child) => [child, ...descendants(child.id)]);
  }
  function accountsIn(ids: string[]) {
    return accounts.filter((account) => ids.includes(account.group_id));
  }
  function statusOptions(name: string) {
    return options.find((row) => row.column_name === name)?.options || (name === "Statut" ? DEFAULT_STATUSES : []);
  }
  function statusLabel(name: string, id: unknown) {
    const option = statusOptions(name).find((item) => item.id === id);
    return option ? label(option.label) : "";
  }

  async function patchGroup(group: Group, data: Record<string, unknown>) {
    const updated = await api<Group>(`/api/accounts/groups/${group.id}`, { method: "PATCH", body: data });
    setGroups((rows) => rows.map((row) => (row.id === group.id ? updated : row)));
    return updated;
  }

  async function saveAccount(account: Account, data: Record<string, unknown>) {
    try {
      const updated = await api<Account>(`/api/accounts/social-accounts/${account.id}`, { method: "PATCH", body: data });
      setAccounts((rows) => rows.map((row) => (row.id === account.id ? updated : row)));
    } catch {
      setError(`cell:${t("Enregistrement impossible.")}`);
    }
  }

  function openWorkspace(id: string) {
    setWsId(id);
    setBoardId(null);
    setError("");
  }

  const errText = error.includes(":") ? error.split(":").slice(1).join(":") : "";

  return (
    <div className="flex min-h-[70vh] gap-4">
      <aside className={`shrink-0 rounded-xl border border-border bg-card p-4 ${barOpen ? "w-64" : "w-12"} hidden md:block`}>
        <button type="button" className="mb-3 text-xs font-semibold text-muted-foreground" onClick={() => setBarOpen((value) => !value)}>
          {barOpen ? t("Replier") : t("Déplier")}
        </button>
        {barOpen ? (
          <>
            <p className="text-xs font-semibold uppercase text-muted-foreground">{t("Espace de travail")}</p>
            <div className="mt-2 space-y-1">
              {workspaces.map((item) => (
                <button key={item.id} type="button" onClick={() => openWorkspace(item.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-secondary">
                  <span className="w-4">{item.id === wsId ? <Check className="h-4 w-4 text-primary" /> : null}</span>
                  {label(item.name)}
                </button>
              ))}
            </div>
            {editable ? (
              <button type="button" className="mt-2 text-sm font-semibold text-primary" onClick={() => setDialog({ kind: "workspace" })}>
                {t("Nouvel espace")}
              </button>
            ) : null}
            <div className="mt-4 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-muted-foreground">{t("Tableaux")}</p>
              {editable ? (
                <button type="button" title={t("Nouveau tableau")} onClick={() => setDialog({ kind: "board-new" })}>
                  <Plus className="h-4 w-4" />
                </button>
              ) : null}
            </div>
            <div className="mt-2 space-y-1">
              {wsBoards.length === 0 ? <p className="text-sm text-muted-foreground">{t("Aucun tableau dans cet espace.")}</p> : null}
              {wsBoards.map((item) => (
                <div key={item.id} className={`flex items-center rounded-lg ${item.id === boardId ? "bg-sidebar-active" : "hover:bg-secondary"}`}>
                  <button type="button" className="min-w-0 flex-1 truncate px-2 py-1.5 text-left text-sm" onClick={() => setBoardId(item.id)}>
                    {label(item.name)}
                  </button>
                  {editable ? (
                    <button type="button" className="px-2" onClick={() => setDialog({ kind: "board-menu", board: item })}>
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        ) : null}
      </aside>
      <div className="min-w-0 flex-1">
        {!board || !workspace ? (
          <WorkspaceHome
            workspace={workspace}
            boards={wsBoards}
            groups={groups}
            accounts={accounts}
            editable={editable}
            label={label}
            countText={countText}
            t={t}
            onOpen={(id) => setBoardId(id)}
            onRename={async (name) => {
              if (!workspace) return;
              try {
                const updated = await api<Workspace>(`/api/accounts/workspaces/${workspace.id}`, { method: "PATCH", body: { name } });
                setWorkspaces((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
              } catch {
                show("ws", new Error("Renommage impossible. Réessayez."), "Renommage impossible. Réessayez.");
              }
            }}
            onDelete={() => setDialog({ kind: "delete-workspace" })}
          />
        ) : (
          <div>
            <BoardToolbar
              t={t}
              members={members}
              groups={groups.filter((group) => group.board_id === board.id)}
              search={search}
              setSearch={setSearch}
              managerFilter={managerFilter}
              setManagerFilter={setManagerFilter}
              hide={hide}
              setHide={(next) => {
                setHide(next);
                saveHide(next);
              }}
              statusTags={options.flatMap((row) => row.options.map((option) => ({ key: `${row.column_name}:${option.id}`, label: label(option.label) })))}
            />
            <p className="text-sm text-muted-foreground">{label(workspace.name)}</p>
            <h1 className="text-2xl font-semibold">{label(board.name)}</h1>
            {groups.filter((group) => group.board_id === board.id && !group.parent_id).length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">{t("Créez une catégorie (ex. « iPhone 1 »), puis ses sous-catégories « TikTok » et « Instagram » pour y ajouter vos comptes.")}</p>
            ) : null}
            <div className="mt-4 space-y-4">
              {groups
                .filter((group) => group.board_id === board.id && !group.parent_id && groupKept(group))
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((group) => (
                  <GroupBlock
                    key={group.id}
                    group={group}
                    groups={groups}
                    accounts={accounts}
                    editable={editable}
                    collapsed={Boolean(collapsed[group.id])}
                    label={label}
                    lang={lang}
                    t={t}
                    members={members}
                    statusOptions={statusOptions}
                    statusLabel={statusLabel}
                    catText={catText}
                    countText={countText}
                    descendants={descendants}
                    onToggle={() => {
                      const next = { ...collapsed, [group.id]: !collapsed[group.id] };
                      setCollapsed(next);
                      localStorage.setItem("roster_accounts_collapsed", JSON.stringify(next));
                    }}
                    onPatchGroup={async (target, data) => {
                      try {
                        await patchGroup(target, data);
                      } catch (err) {
                        show(target.id, err, "Renommage impossible. Réessayez.");
                      }
                    }}
                    onCreateChild={() => setDialog({ kind: "group", parent: group })}
                    onDelete={() => setDialog({ kind: "delete-group", group })}
                    onSaveAccount={saveAccount}
                    onDeleteAccount={(account) => setDialog({ kind: "delete-account", account })}
                    onAddColumn={(kind) => setDialog({ kind: "add-column", group, columnKind: kind, step: 1 })}
                    onEditStatus={(payload) => setDialog({ kind: "status", ...payload })}
                    onEditLink={(payload) => setDialog({ kind: "link", ...payload })}
                    onEditNotes={(payload) => setDialog({ kind: "notes", ...payload })}
                    setGroups={setGroups}
                    setAccounts={setAccounts}
                    error={errText}
                    filtering={filtering}
                    visibleIds={filtering ? visibleAccountIds : null}
                    selected={selected}
                    onToggleAccount={(id) => setSelected((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]))}
                    onToggleGroup={(ids, on) => setSelected((current) => on ? Array.from(new Set([...current, ...ids])) : current.filter((item) => !ids.includes(item)))}
                    onOpenActivity={setActivityGroup}
                    shownGroups={groups.filter((group) => group.board_id === board.id && groupKept(group))}
                  />
                ))}
            </div>
            {editable ? (
              <button type="button" className="mt-4 h-9 rounded-[10px] border border-border px-4 text-sm font-semibold" onClick={() => setDialog({ kind: "group", parent: null })}>
                {t("Ajouter un groupe")}
              </button>
            ) : null}
          </div>
        )}
        {errText && error.startsWith("load") ? <p className="mt-2 text-sm text-danger">{errText}</p> : null}
      </div>
      <AccountsDialogs
        dialog={dialog}
        setDialog={setDialog}
        t={t}
        workspace={workspace}
        onCreatedWorkspace={async (name) => {
          try {
            const row = await api<Workspace>("/api/accounts/workspaces", { body: { name } });
            setWorkspaces((rows) => [...rows, row]);
            openWorkspace(row.id);
            setDialog(null);
          } catch (err) {
            show("dlg", err, "Impossible de créer l'espace. Réessayez.");
          }
        }}
        onBoard={async (action, name, target) => {
          try {
            if (action === "create" && workspace) {
              const row = await api<Board>("/api/accounts/boards", { body: { name, workspace_id: workspace.id } });
              setBoards((rows) => [...rows, row]);
              setBoardId(row.id);
            } else if (action === "rename" && target) {
              const row = await api<Board>(`/api/accounts/boards/${target.id}`, { method: "PATCH", body: { name } });
              setBoards((rows) => rows.map((item) => (item.id === row.id ? row : item)));
            } else if (action === "delete" && target) {
              await api(`/api/accounts/boards/${target.id}`, { method: "DELETE" });
              setBoards((rows) => rows.filter((item) => item.id !== target.id));
              setGroups((rows) => rows.filter((item) => item.board_id !== target.id));
              if (boardId === target.id) setBoardId(null);
            }
            setDialog(null);
          } catch (err) {
            show("dlg", err, "L'opération a échoué. Réessayez.");
          }
        }}
        onGroup={async (name, parent: Group | null) => {
          if (!board || !workspace) return;
          try {
            const row = await api<Group>("/api/accounts/groups", { body: { name, board_id: board.id, workspace_id: workspace.id, parent_id: parent?.id || null } });
            setGroups((rows) => [...rows, row]);
            setDialog(null);
          } catch (err) {
            show("dlg", err, "Impossible de créer la catégorie. Réessayez.");
          }
        }}
        onDeleteGroup={async (group: Group) => {
          const ids = [group.id, ...descendants(group.id).map((item) => item.id)];
          await api(`/api/accounts/groups/${group.id}`, { method: "DELETE" });
          setGroups((rows) => rows.filter((item) => !ids.includes(item.id)));
          setAccounts((rows) => rows.filter((item) => !ids.includes(item.group_id)));
          setDialog(null);
        }}
        onDeleteAccount={async (account: Account) => {
          await api(`/api/accounts/social-accounts/${account.id}`, { method: "DELETE" });
          setAccounts((rows) => rows.filter((item) => item.id !== account.id));
          setDialog(null);
        }}
        onDeleteWorkspace={async () => {
          if (!workspace) return;
          await api(`/api/accounts/workspaces/${workspace.id}`, { method: "DELETE" });
          const rest = workspaces.filter((item) => item.id !== workspace.id);
          setWorkspaces(rest);
          setBoards((rows) => rows.filter((item) => item.workspace_id !== workspace.id));
          setWsId(rest[0]?.id || null);
          setBoardId(null);
          setDialog(null);
          if (rest.length === 0) refresh().catch(() => undefined);
        }}
        onAddColumn={async (group: Group, kind: "account" | "category", type: ColumnType, name: string) => {
          if (name === "Accounts") {
            await patchGroup(group, { name_column: { ...group.name_column, hidden: false } });
            setDialog(null);
            return;
          }
          const list = kind === "account" ? group.columns : group.category_columns;
          if (list.some((column) => column.name.toLowerCase() === name.toLowerCase())) throw new Error("Une colonne porte déjà ce nom.");
          const column: ColumnDef = { id: `col_${Date.now()}`, name, type, width: 128, options: type === "status" && kind === "category" ? DEFAULT_STATUSES.map((item) => ({ ...item })) : undefined };
          await patchGroup(group, kind === "account" ? { columns: [...list, column] } : { category_columns: [...list, column] });
          setDialog(null);
        }}
        onSaveOptions={async (columnName: string, next: StatusOption[], scope: { group?: Group; columnId?: string; kind?: string }) => {
          const labels = next.map((item) => item.label.trim());
          if (labels.some((item) => !item) || new Set(labels).size !== labels.length) throw new Error("Chaque statut doit avoir un nom unique et non vide.");
          if (scope.kind === "shared") {
            const row = await api<OptRow>("/api/accounts/column-options", { body: { column_name: columnName, options: next } });
            setOptions((rows) => {
              const without = rows.filter((item) => item.column_name !== columnName);
              return [...without, row];
            });
          } else if (scope.group && scope.kind === "name") {
            await patchGroup(scope.group, { name_column: { ...scope.group.name_column, options: next } });
          } else if (scope.group && scope.columnId) {
            const key = scope.kind === "category" ? "category_columns" : "columns";
            const list = (scope.kind === "category" ? scope.group.category_columns : scope.group.columns).map((column) => (column.id === scope.columnId ? { ...column, options: next } : column));
            await patchGroup(scope.group, { [key]: list });
          }
          setDialog(null);
        }}
        error={error.startsWith("dlg") ? errText : ""}
        accountsIn={accountsIn}
      />
      <SelectionBar
        count={selected.length}
        t={t}
        members={members}
        onClear={() => setSelected([])}
        onManager={async (id) => {
          await api("/api/accounts/bulk", { body: { action: "manager", ids: selected, manager_id: id === "none" ? null : id } });
          setAccounts((rows) => rows.map((row) => (selected.includes(row.id) ? { ...row, manager_id: id === "none" ? null : id } : row)));
          setSelected([]);
        }}
        onDelete={async () => {
          await api("/api/accounts/bulk", { body: { action: "delete", ids: selected } });
          setAccounts((rows) => rows.filter((row) => !selected.includes(row.id)));
          setSelected([]);
        }}
      />
      <ActivityPanel group={activityGroup} onClose={() => setActivityGroup(null)} editable={editable} user={user} lang={lang} t={t} />
    </div>
  );
}

function WorkspaceHome({
  workspace,
  boards,
  groups,
  accounts,
  editable,
  label,
  countText,
  t,
  onOpen,
  onRename,
  onDelete,
}: {
  workspace: Workspace | null;
  boards: Board[];
  groups: Group[];
  accounts: Account[];
  editable: boolean;
  label: (name: string) => string;
  countText: (n: number) => string;
  t: (text: string, vars?: Record<string, string | number>) => string;
  onOpen: (id: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(workspace?.name || "");
  useEffect(() => setName(workspace?.name || ""), [workspace?.name]);
  if (!workspace) return <p className="text-sm text-muted-foreground">{t("Chargement…")}</p>;
  const shown = label(workspace.name);
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-2xl font-semibold text-white">{shown.slice(0, 1).toUpperCase()}</div>
        {editing && editable ? (
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              setEditing(false);
              if (name.trim()) onRename(name.trim());
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") (event.target as HTMLInputElement).blur();
            }}
            className="text-2xl font-semibold bg-transparent outline-none"
          />
        ) : (
          <button type="button" className="text-2xl font-semibold" onClick={() => editable && setEditing(true)}>
            {shown}
          </button>
        )}
        {editable ? (
          <button type="button" title={t("Supprimer l'espace")} onClick={onDelete} className="text-danger">
            <Trash2 className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{t("Sélectionnez un tableau pour accéder à ses comptes.")}</p>
      <div className="mt-3 space-y-2">
        {boards.length === 0 ? <p className="text-sm">{t("Aucun tableau dans cet espace. Utilisez le + à côté de « Tableaux » pour en créer un.")}</p> : null}
        {boards.map((board) => {
          const ids = groups.filter((group) => group.board_id === board.id).map((group) => group.id);
          const n = accounts.filter((account) => ids.includes(account.group_id)).length;
          return (
            <button key={board.id} type="button" onClick={() => onOpen(board.id)} className="flex w-full items-center justify-between rounded-xl border border-border p-4 text-left">
              <span className="font-semibold">{label(board.name)}</span>
              <span className="text-sm text-muted-foreground">{countText(n)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GroupBlock(props: {
  group: Group;
  groups: Group[];
  accounts: Account[];
  editable: boolean;
  collapsed: boolean;
  label: (name: string) => string;
  lang: Lang;
  t: (text: string, vars?: Record<string, string | number>) => string;
  members: { id: string; email: string; full_name: string; nickname: string; team_role: string; perms: string[] }[];
  statusOptions: (name: string) => StatusOption[];
  statusLabel: (name: string, id: unknown) => string;
  catText: (n: number) => string;
  countText: (n: number) => string;
  descendants: (id: string) => Group[];
  onToggle: () => void;
  onPatchGroup: (group: Group, data: Record<string, unknown>) => Promise<void>;
  onCreateChild: () => void;
  onDelete: () => void;
  onSaveAccount: (account: Account, data: Record<string, unknown>) => Promise<void>;
  onDeleteAccount: (account: Account) => void;
  onAddColumn: (kind: "account" | "category") => void;
  onEditStatus: (payload: Record<string, unknown>) => void;
  onEditLink: (payload: Record<string, unknown>) => void;
  onEditNotes: (payload: Record<string, unknown>) => void;
  setGroups: React.Dispatch<React.SetStateAction<Group[]>>;
  setAccounts: React.Dispatch<React.SetStateAction<Account[]>>;
  error: string;
  filtering?: boolean;
  visibleIds?: string[] | null;
  selected?: string[];
  onToggleAccount?: (id: string) => void;
  onToggleGroup?: (ids: string[], on: boolean) => void;
  onOpenActivity?: (group: Group) => void;
  shownGroups?: Group[];
}) {
  const { group, t, label, editable } = props;
  const groups = props.shownGroups || props.groups;
  const children = groups.filter((item) => item.parent_id === group.id).sort((a, b) => a.sort_order - b.sort_order);
  const branch = props.descendants(group.id);
  const accountCount = props.accounts.filter((account) => branch.some((item) => item.id === item.id && account.group_id === item.id) || account.group_id === group.id).length;
  const categoryCount = branch.length;
  const [name, setName] = useState(group.name);
  const [editing, setEditing] = useState(false);
  useEffect(() => setName(group.name), [group.name]);
  const isRoot = !group.parent_id;
  const color = group.color || "none";

  async function rename() {
    setEditing(false);
    if (!name.trim() || name.trim() === group.name) return;
    await props.onPatchGroup(group, { name: name.trim() });
  }

  const header = (
    <div className={`flex flex-wrap items-center gap-2 ${isRoot ? "" : `border-l-4 pl-3 ${COLOR_BORDER[color] || "border-slate-400"}`}`}>
      {editable && !props.filtering ? (
        <span title={t("Déplacer")} draggable onDragStart={(event) => event.dataTransfer.setData("text/group", group.id)}>
          <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" />
        </span>
      ) : null}
      {editing && editable ? (
        <input autoFocus value={name} onChange={(event) => setName(event.target.value)} onBlur={rename} onKeyDown={(event) => event.key === "Enter" && rename()} className={`bg-transparent font-semibold outline-none ${isRoot ? `text-xl ${COLOR_TEXT[color]}` : ""}`} title={t("Cliquer pour renommer")} />
      ) : (
        <button type="button" title={t("Cliquer pour renommer")} onClick={() => editable && setEditing(true)} className={`font-semibold ${isRoot ? `text-xl ${COLOR_TEXT[color]}` : ""}`}>
          {label(group.name)}
        </button>
      )}
      {isRoot ? (
        <span className="text-sm text-muted-foreground">
          {props.catText(categoryCount)} · {props.countText(accountCount)}
        </span>
      ) : (
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{props.accounts.filter((account) => account.group_id === group.id).length}</span>
      )}
      {isRoot ? (
        <button type="button" className="text-sm" onClick={props.onToggle}>
          {props.collapsed ? t("Déplier") : t("Replier")}
        </button>
      ) : null}
      <ActivityButton t={t} onClick={() => props.onOpenActivity?.(group)} />
      {props.onToggleGroup ? (
        <input
          type="checkbox"
          checked={props.accounts.filter((account) => account.group_id === group.id || props.descendants(group.id).some((item) => item.id === account.group_id)).every((account) => props.selected?.includes(account.id)) && props.accounts.some((account) => account.group_id === group.id || props.descendants(group.id).some((item) => item.id === account.group_id))}
          onChange={(event) => {
            const ids = props.accounts.filter((account) => account.group_id === group.id || props.descendants(group.id).some((item) => item.id === account.group_id)).map((account) => account.id);
            props.onToggleGroup?.(ids, event.target.checked);
          }}
        />
      ) : null}
      <div className="ml-auto flex items-center gap-1">
        {editable ? (
          <button type="button" className="text-sm font-semibold" onClick={props.onCreateChild}>
            {t("Créer une sous-catégorie")}
          </button>
        ) : null}
        {editable
          ? GROUP_COLORS.map((item) => (
              <button key={item} type="button" title={item} className={`h-4 w-4 rounded-full ${COLOR_BG[item]}`} onClick={() => props.onPatchGroup(group, { color: item })} />
            ))
          : null}
        {editable ? (
          <button type="button" className="text-danger" onClick={props.onDelete}>
            <Trash2 className="h-4 w-4" />
          </button>
        ) : null}
      </div>
    </div>
  );

  if (isRoot && props.collapsed) {
    return <div className={`rounded-xl border border-border border-l-4 p-4 ${COLOR_BORDER[color]}`}>{header}</div>;
  }

  return (
    <section
      className="space-y-3"
      onDragOver={(event) => editable && !props.filtering && event.preventDefault()}
      onDrop={(event) => {
        const id = event.dataTransfer.getData("text/group");
        if (!id || !editable || props.filtering) return;
        const moving = groups.find((item) => item.id === id);
        if (!moving || moving.parent_id !== group.parent_id || moving.board_id !== group.board_id || moving.id === group.id) return;
        const siblings = groups.filter((item) => item.parent_id === group.parent_id && item.board_id === group.board_id).sort((a, b) => a.sort_order - b.sort_order);
        const rest = siblings.filter((item) => item.id !== id);
        const index = rest.findIndex((item) => item.id === group.id);
        const next = [...rest.slice(0, index), moving, ...rest.slice(index)];
        next.forEach((item, position) => {
          props.onPatchGroup(item, { sort_order: position });
        });
      }}
    >
      {header}
      {props.error ? <p className="text-sm text-danger">{props.error}</p> : null}
      {children.length > 0 && group.category_columns.length >= 0 ? (
        <CategoryRow {...props} group={group} childrenGroups={children} />
      ) : null}
      {children.map((child) => (
        <div key={child.id} className="ml-4">
          <GroupBlock {...props} group={child} collapsed={false} />
        </div>
      ))}
      {children.length === 0 && isRoot ? (
        editable ? (
          <button type="button" className="w-full rounded-xl border border-dashed border-border p-6 text-sm font-semibold" onClick={props.onCreateChild}>
            {t("Créer une catégorie")}
          </button>
        ) : null
      ) : null}
      {children.length === 0 && !isRoot ? (
        <AccountTable {...props} group={group} />
      ) : null}
    </section>
  );
}

function CategoryRow({
  group,
  childrenGroups,
  editable,
  t,
  label,
  onAddColumn,
  onPatchGroup,
  statusOptions,
  onEditStatus,
}: {
  group: Group;
  childrenGroups: Group[];
  editable: boolean;
  t: (text: string, vars?: Record<string, string | number>) => string;
  label: (name: string) => string;
  onAddColumn: (kind: "account" | "category") => void;
  onPatchGroup: (group: Group, data: Record<string, unknown>) => Promise<void>;
  statusOptions: (name: string) => StatusOption[];
  onEditStatus: (payload: Record<string, unknown>) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <div className="flex min-w-max items-center gap-2 bg-secondary/60 px-3 py-2 text-sm font-semibold">
        <span>{t("Catégories")}</span>
        {group.category_columns.map((column) => (
          <span key={column.id} style={{ width: column.width }} className="truncate px-2">
            {label(column.name)}
          </span>
        ))}
        {editable ? (
          <button type="button" onClick={() => onAddColumn("category")}>
            <Plus className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {childrenGroups.map((child) => (
        <div key={child.id} className="flex min-w-max items-center gap-2 border-t border-border px-3 py-2 text-sm">
          <span className="w-40 truncate">{label(child.name)}</span>
          {group.category_columns.map((column) => (
            <CategoryCell key={column.id} column={column} group={child} parent={group} editable={editable} label={label} t={t} statusOptions={statusOptions} onEditStatus={onEditStatus} onPatchGroup={onPatchGroup} />
          ))}
        </div>
      ))}
    </div>
  );
}

function CategoryCell(props: {
  column: ColumnDef;
  group: Group;
  parent: Group;
  editable: boolean;
  label: (name: string) => string;
  t: (text: string) => string;
  statusOptions: (name: string) => StatusOption[];
  onEditStatus: (payload: Record<string, unknown>) => void;
  onPatchGroup: (group: Group, data: Record<string, unknown>) => Promise<void>;
}) {
  const value = props.group.category_fields[props.column.id];
  if (props.column.type === "status") {
    const options = props.column.options?.length ? props.column.options : props.statusOptions(props.column.name);
    const current = options.find((item) => item.id === value);
    return (
      <button type="button" disabled={!props.editable} className="rounded-full px-2 py-0.5 text-xs text-white" style={{ width: props.column.width }} onClick={() => props.onEditStatus({ group: props.group, parent: props.parent, column: props.column, scope: "category-value" })}>
        <span className={`inline-block rounded-full px-2 py-0.5 ${current ? COLOR_BG[current.color] : "bg-secondary text-foreground"}`}>{current ? props.label(current.label) : props.t("Sans statut")}</span>
      </button>
    );
  }
  return (
    <input
      disabled={!props.editable && props.column.type !== "text"}
      style={{ width: props.column.width }}
      defaultValue={props.column.type === "link" ? linkCell(value).url : textCell(value).text}
      className="rounded bg-transparent px-2 py-1 text-sm"
      onBlur={(event) => {
        const fields = { ...props.group.category_fields, [props.column.id]: props.column.type === "link" ? { url: event.target.value, text: "" } : { text: event.target.value, color: textCell(value).color } };
        props.onPatchGroup(props.group, { category_fields: fields });
      }}
    />
  );
}

function AccountTable(props: {
  group: Group;
  accounts: Account[];
  editable: boolean;
  label: (name: string) => string;
  lang: Lang;
  t: (text: string, vars?: Record<string, string | number>) => string;
  members: { id: string; email: string; full_name: string; nickname: string; team_role: string; perms: string[] }[];
  statusOptions: (name: string) => StatusOption[];
  statusLabel: (name: string, id: unknown) => string;
  onPatchGroup: (group: Group, data: Record<string, unknown>) => Promise<void>;
  onSaveAccount: (account: Account, data: Record<string, unknown>) => Promise<void>;
  onDeleteAccount: (account: Account) => void;
  onAddColumn: (kind: "account" | "category") => void;
  onEditStatus: (payload: Record<string, unknown>) => void;
  onEditLink: (payload: Record<string, unknown>) => void;
  onEditNotes: (payload: Record<string, unknown>) => void;
  setAccounts: React.Dispatch<React.SetStateAction<Account[]>>;
  visibleIds?: string[] | null;
  selected?: string[];
  onToggleAccount?: (id: string) => void;
  accountsAll?: Account[];
}) {
  const rows = props.accounts.filter((account) => account.group_id === props.group.id && (!props.visibleIds || props.visibleIds.includes(account.id)));
  const scroll = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(0);
  const nameColumn = props.group.name_column;
  const columns = props.group.columns;

  function measure() {
    const node = scroll.current;
    if (!node) return;
    const hidden = node.scrollWidth - node.scrollLeft - node.clientWidth;
    setMore(hidden > 24 ? Math.max(1, Math.round(hidden / 128)) : 0);
  }
  useEffect(() => {
    const node = scroll.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      node.scrollLeft += event.deltaY;
      measure();
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    measure();
    return () => node.removeEventListener("wheel", onWheel);
  }, [columns.length, rows.length]);

  async function reorder(from: string, to: string) {
    const list = [...columns];
    const a = list.findIndex((column) => column.id === from);
    const b = list.findIndex((column) => column.id === to);
    if (a < 0 || b < 0) return;
    const [item] = list.splice(a, 1);
    list.splice(b, 0, item!);
    await props.onPatchGroup(props.group, { columns: list });
  }

  return (
    <div className={`relative rounded-xl border border-l-4 ${COLOR_BORDER[props.group.color] || "border-slate-400"}`}>
      <div ref={scroll} onScroll={measure} className="overflow-x-auto">
        <table className="min-w-max border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="w-8" />
              {!nameColumn.hidden ? (
                <th className="px-2 py-2 text-left font-semibold" style={{ minWidth: 160 }}>
                  <span>{props.t("Accounts")}</span>
                  {props.editable ? (
                    <button type="button" className="ml-2" onClick={() => props.onPatchGroup(props.group, { name_column: { ...nameColumn, hidden: true } })}>
                      <X className="inline h-3 w-3" />
                    </button>
                  ) : null}
                </th>
              ) : null}
              {columns.map((column) => (
                <ColumnHead key={column.id} column={column} group={props.group} editable={props.editable} label={props.label} t={props.t} onPatchGroup={props.onPatchGroup} onReorder={reorder} />
              ))}
              <th className="px-2 py-2 text-left">{props.t("Manager")}</th>
              <th className="px-2">
                {props.editable ? (
                  <button type="button" title={props.t("Nom de la colonne")} onClick={() => props.onAddColumn("account")}>
                    <Plus className="h-4 w-4" />
                  </button>
                ) : null}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 3} className="px-3 py-3 text-muted-foreground">
                  {props.t("Aucun compte.")}
                </td>
              </tr>
            ) : null}
            {rows.map((account) => (
              <tr key={account.id} className="border-t border-border">
                <td className="px-2">
                  <input type="checkbox" checked={Boolean(props.selected?.includes(account.id))} onChange={() => props.onToggleAccount?.(account.id)} />
                </td>
                {!nameColumn.hidden ? (
                  <td className="px-2 py-1">
                    <NameCell account={account} group={props.group} editable={props.editable} lang={props.lang} t={props.t} label={props.label} statusOptions={props.statusOptions} onSaveAccount={props.onSaveAccount} onEditStatus={props.onEditStatus} onEditLink={props.onEditLink} />
                  </td>
                ) : null}
                {columns.map((column) => (
                  <td key={column.id} className="px-2 py-1" style={{ minWidth: column.width }}>
                    <DataCell account={account} column={column} group={props.group} editable={props.editable} label={props.label} t={props.t} rows={rows} statusOptions={props.statusOptions} statusLabel={props.statusLabel} onSaveAccount={props.onSaveAccount} onEditStatus={props.onEditStatus} onEditLink={props.onEditLink} onEditNotes={props.onEditNotes} selected={props.selected} setAccounts={props.setAccounts} />
                  </td>
                ))}
                <td className="px-2">
                  <ManagerSelect members={props.members} value={account.manager_id} disabled={!props.editable} onChange={(id) => props.onSaveAccount(account, { manager_id: id })} />
                </td>
                <td className="px-2">
                  <button type="button" className="text-danger" onClick={() => props.onDeleteAccount(account)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {props.editable ? (
              <AddRow group={props.group} columns={columns} members={props.members} t={props.t} lang={props.lang} setAccounts={props.setAccounts} />
            ) : null}
          </tbody>
        </table>
      </div>
      {more > 0 ? <span className="absolute right-2 top-2 rounded-full bg-primary px-2 py-0.5 text-xs text-white">+{more}</span> : null}
    </div>
  );
}

function ColumnHead({
  column,
  group,
  editable,
  label,
  t,
  onPatchGroup,
  onReorder,
}: {
  column: ColumnDef;
  group: Group;
  editable: boolean;
  label: (name: string) => string;
  t: (text: string) => string;
  onPatchGroup: (group: Group, data: Record<string, unknown>) => Promise<void>;
  onReorder: (from: string, to: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(column.name);
  const [localError, setLocalError] = useState("");
  async function commit() {
    setEditing(false);
    const next = name.trim();
    if (!next) return setLocalError(t("Le nom ne peut pas être vide."));
    if (group.columns.some((item) => item.id !== column.id && item.name.toLowerCase() === next.toLowerCase())) return setLocalError(t("Une colonne porte déjà ce nom."));
    setLocalError("");
    if (next !== column.name) await onPatchGroup(group, { columns: group.columns.map((item) => (item.id === column.id ? { ...item, name: next } : item)) });
  }
  return (
    <th
      className="relative px-2 py-2 text-left font-semibold"
      style={{ minWidth: column.width, width: column.width }}
      draggable={editable}
      onDragStart={(event) => event.dataTransfer.setData("text/column", column.id)}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => onReorder(event.dataTransfer.getData("text/column"), column.id)}
    >
      {editing && editable && !isLockedColumn(column) ? (
        <input autoFocus value={name} onChange={(event) => setName(event.target.value)} onBlur={commit} onKeyDown={(event) => event.key === "Enter" && commit()} className="w-full bg-transparent outline-none" />
      ) : (
        <button type="button" onClick={() => editable && !isLockedColumn(column) && setEditing(true)}>
          {label(column.name)}
        </button>
      )}
      {editable ? (
        <select
          className="ml-1 bg-transparent text-xs"
          value={column.type}
          onChange={(event) => onPatchGroup(group, { columns: group.columns.map((item) => (item.id === column.id ? { ...item, type: event.target.value as ColumnType } : item)) })}
        >
          <option value="link">{t("Lien")}</option>
          <option value="text">{t("Texte")}</option>
          <option value="status">{t("Statut")}</option>
        </select>
      ) : null}
      {editable ? (
        <button type="button" className="ml-1" onClick={() => { if (window.confirm(t("Supprimer cette colonne ?"))) onPatchGroup(group, { columns: group.columns.filter((item) => item.id !== column.id) }); }}>
          <X className="inline h-3 w-3" />
        </button>
      ) : null}
      {localError ? <span className="block text-xs font-normal text-danger">{localError}</span> : null}
      {editable ? (
        <span
          className="absolute right-0 top-0 h-full w-1 cursor-col-resize"
          onMouseDown={(event) => {
            const start = event.clientX;
            const width = column.width;
            const move = (ev: MouseEvent) => {
              const next = Math.min(480, Math.max(80, width + ev.clientX - start));
              column.width = next;
            };
            const up = () => {
              window.removeEventListener("mousemove", move);
              window.removeEventListener("mouseup", up);
              onPatchGroup(group, { columns: group.columns.map((item) => (item.id === column.id ? { ...item, width: column.width } : item)) });
            };
            window.addEventListener("mousemove", move);
            window.addEventListener("mouseup", up);
          }}
        />
      ) : null}
    </th>
  );
}

function NameCell(props: {
  account: Account;
  group: Group;
  editable: boolean;
  lang: Lang;
  t: (text: string, vars?: Record<string, string | number>) => string;
  label: (name: string) => string;
  statusOptions: (name: string) => StatusOption[];
  onSaveAccount: (account: Account, data: Record<string, unknown>) => Promise<void>;
  onEditStatus: (payload: Record<string, unknown>) => void;
  onEditLink: (payload: Record<string, unknown>) => void;
}) {
  const type = props.group.name_column.type;
  if (type === "text") {
    return (
      <input
        disabled={!props.editable}
        title={props.t("Ajouté le {date}", { date: formatDateTime(props.account.created_at, props.lang) })}
        defaultValue={props.account.handle}
        className="w-full bg-transparent outline-none"
        onBlur={(event) => {
          const handle = event.target.value.replace(/^@+/, "").trim();
          if (handle && handle !== props.account.handle) props.onSaveAccount(props.account, { handle });
        }}
      />
    );
  }
  const value = props.account.values.name;
  if (type === "link") {
    const link = linkCell(value);
    const shown = link.text || link.url || props.account.handle;
    return (
      <button type="button" className="text-primary" onClick={() => props.onEditLink({ account: props.account, columnId: "name", nameColumn: true })}>
        {shown}
      </button>
    );
  }
  const options = props.group.name_column.options || [];
  const current = options.find((item) => item.id === value);
  return (
    <button type="button" onClick={() => props.onEditStatus({ account: props.account, group: props.group, columnId: "name", scope: "name" })}>
      {current ? props.label(current.label) : props.account.handle}
    </button>
  );
}

function DataCell(props: {
  account: Account;
  column: ColumnDef;
  group: Group;
  editable: boolean;
  label: (name: string) => string;
  t: (text: string, vars?: Record<string, string | number>) => string;
  rows: Account[];
  statusOptions: (name: string) => StatusOption[];
  statusLabel: (name: string, id: unknown) => string;
  onSaveAccount: (account: Account, data: Record<string, unknown>) => Promise<void>;
  onEditStatus: (payload: Record<string, unknown>) => void;
  onEditLink: (payload: Record<string, unknown>) => void;
  onEditNotes: (payload: Record<string, unknown>) => void;
  selected?: string[];
  setAccounts?: React.Dispatch<React.SetStateAction<Account[]>>;
}) {
  const raw = props.account.values[props.column.id];
  if (props.column.name === "Notes" && props.column.type === "text") {
    return (
      <button type="button" className="text-primary" onClick={() => props.onEditNotes({ account: props.account, column: props.column })}>
        {textCell(raw).text || props.t("Notes")}
      </button>
    );
  }
  if (props.column.type === "link") {
    const link = linkCell(raw);
    return (
      <span className="inline-flex items-center gap-1">
        {link.url ? (
          <a href={link.url} target="_blank" rel="noreferrer" className="text-primary">
            {link.text || link.url}
          </a>
        ) : null}
        {props.editable ? (
          <button type="button" onClick={() => props.onEditLink({ account: props.account, column: props.column })}>
            ✎
          </button>
        ) : null}
      </span>
    );
  }
  if (props.column.type === "status") {
    const currentId = typeof raw === "string" ? raw : "";
    const option = props.statusOptions(props.column.name).find((item) => item.id === currentId);
    return (
      <button type="button" disabled={!props.editable} onClick={() => props.onEditStatus({ account: props.account, group: props.group, column: props.column, scope: "shared" })}>
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs text-white ${option ? COLOR_BG[option.color] : "bg-secondary !text-foreground"}`}>
          {option ? props.label(option.label) : props.t("Sans statut")}
        </span>
      </button>
    );
  }
  const cell = textCell(raw);
  const suggestions = Array.from(new Set(props.rows.map((row) => textCell(row.values[props.column.id]).text).filter(Boolean))).slice(0, 6);
  return (
    <span className="group relative inline-flex items-center gap-1" title={cell.text}>
      <input
        list={`sug-${props.group.id}-${props.column.id}`}
        defaultValue={cell.text}
        className={`max-w-[220px] rounded px-1 ${COLOR_TEXT[cell.color] || ""} bg-transparent outline-none`}
        onBlur={(event) => props.onSaveAccount(props.account, { values: { [props.column.id]: { text: event.target.value, color: cell.color } } })}
      />
      <datalist id={`sug-${props.group.id}-${props.column.id}`}>
        {suggestions.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <span className="hidden gap-0.5 group-hover:inline-flex">
        {TAG_COLORS.map((color) => (
          <button key={color} type="button" className={`h-3 w-3 rounded-full ${COLOR_BG[color]}`} onClick={() => {
            const ids = props.selected?.includes(props.account.id) ? props.selected : [props.account.id];
            if (ids.length > 1) {
              api("/api/accounts/bulk", { body: { action: "color", ids, column_id: props.column.id, column_name: props.column.name, color } }).then(() => {
                props.setAccounts?.((rows) => rows.map((row) => ids.includes(row.id) ? { ...row, values: { ...row.values, [props.column.id]: { text: textCell(row.values[props.column.id]).text, color } } } : row));
              });
              return;
            }
            props.onSaveAccount(props.account, { values: { [props.column.id]: { text: cell.text, color } } });
          }} />
        ))}
      </span>
    </span>
  );
}

function AddRow({
  group,
  columns,
  members,
  t,
  lang,
  setAccounts,
}: {
  group: Group;
  columns: ColumnDef[];
  members: { id: string; email: string; full_name: string; nickname: string; team_role: string; perms: string[] }[];
  t: (text: string, vars?: Record<string, string | number>) => string;
  lang: Lang;
  setAccounts: React.Dispatch<React.SetStateAction<Account[]>>;
}) {
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState("");
  const [manager, setManager] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  async function submit() {
    const finalHandle = group.name_column.hidden ? `${t("Compte")} ${formatDateTime(new Date(), lang)}` : handle.replace(/^@+/, "").trim();
    if (!group.name_column.hidden && !finalHandle) return;
    const row = await api<Account>("/api/accounts/social-accounts", { body: { group_id: group.id, handle: finalHandle, manager_id: manager, values } });
    setAccounts((rows) => [...rows, row]);
    setOpen(false);
    setHandle("");
    setValues({});
    setManager(null);
  }
  if (!open) {
    return (
      <tr>
        <td colSpan={columns.length + 3} className="px-2 py-2">
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => setOpen(true)}>
            {t("+ Ajouter un compte")}
          </button>
        </td>
      </tr>
    );
  }
  return (
    <tr>
      {!group.name_column.hidden ? (
        <td className="px-2">
          <input
            autoFocus
            placeholder={t("Nom du compte")}
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
              if (event.key === "Escape") setOpen(false);
            }}
            className="w-full bg-transparent outline-none"
          />
        </td>
      ) : null}
      {columns.map((column) => (
        <td key={column.id} className="px-2">
          <input
            className="w-full bg-transparent outline-none"
            onChange={(event) => setValues((current) => ({ ...current, [column.id]: column.type === "link" ? { url: event.target.value, text: "" } : { text: event.target.value, color: "slate" } }))}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
              if (event.key === "Escape") setOpen(false);
            }}
          />
        </td>
      ))}
      <td>
        <ManagerSelect members={members} value={manager} compact onChange={setManager} />
      </td>
      <td>
        <button type="button" onClick={submit}>
          <Check className="h-4 w-4 text-primary" />
        </button>
      </td>
    </tr>
  );
}

function AccountsDialogs(props: {
  dialog: Record<string, unknown> | null;
  setDialog: (value: Record<string, unknown> | null) => void;
  t: (text: string, vars?: Record<string, string | number>) => string;
  workspace: Workspace | null;
  onCreatedWorkspace: (name: string) => void;
  onBoard: (action: "create" | "rename" | "delete", name: string, board?: Board) => void;
  onGroup: (name: string, parent: Group | null) => void;
  onDeleteGroup: (group: Group) => void;
  onDeleteAccount: (account: Account) => void;
  onDeleteWorkspace: () => void;
  onAddColumn: (group: Group, kind: "account" | "category", type: ColumnType, name: string) => Promise<void>;
  onSaveOptions: (columnName: string, next: StatusOption[], scope: { group?: Group; columnId?: string; kind?: string }) => Promise<void>;
  error: string;
  accountsIn: (ids: string[]) => Account[];
}) {
  const { dialog, t, setDialog } = props;
  const [text, setText] = useState("");
  const [colType, setColType] = useState<ColumnType>("text");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState("");
  const [note, setNote] = useState("");
  const [draftOptions, setDraftOptions] = useState<StatusOption[]>([]);
  useEffect(() => {
    setText("");
    setLinkError("");
    if (dialog?.kind === "link") {
      const account = dialog.account as Account;
      const column = dialog.column as ColumnDef | undefined;
      const raw = dialog.nameColumn ? account.values.name : column ? account.values[column.id] : null;
      const link = linkCell(raw);
      setLinkUrl(link.url);
      setLinkText(link.text);
    }
    if (dialog?.kind === "notes") {
      const account = dialog.account as Account;
      const column = dialog.column as ColumnDef;
      setNote(textCell(account.values[column.id]).text);
    }
    if (dialog?.kind === "status-edit") setDraftOptions(asOptions(dialog.options));
  }, [dialog]);
  if (!dialog) return null;
  const kind = String(dialog.kind);
  return (
    <>
      <Dialog open={kind === "workspace"} title={t("Nouvel espace")} onClose={() => setDialog(null)}>
        <input value={text} placeholder={t("Nom de l'espace")} onChange={(event) => setText(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
        {props.error ? <p className="mt-2 text-sm text-danger">{props.error}</p> : null}
        <button type="button" className="mt-3 h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white" onClick={() => props.onCreatedWorkspace(text.trim())}>
          {t("Créer l'espace")}
        </button>
      </Dialog>
      <Dialog open={kind === "board-new" || kind === "board-rename"} title={kind === "board-new" ? t("Nouveau tableau") : t("Renommer le tableau")} onClose={() => setDialog(null)}>
        <input value={text} placeholder={t("Nom du tableau")} onChange={(event) => setText(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
        {props.error ? <p className="mt-2 text-sm text-danger">{props.error}</p> : null}
        <div className="mt-3 flex gap-2">
          <button type="button" className="h-9 rounded-[10px] border border-border px-4 text-sm" onClick={() => setDialog(null)}>
            {t("Annuler")}
          </button>
          <button type="button" className="h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white" onClick={() => props.onBoard(kind === "board-new" ? "create" : "rename", text.trim(), dialog.board as Board | undefined)}>
            {t("Enregistrer")}
          </button>
        </div>
      </Dialog>
      <Dialog open={kind === "board-menu"} title={(dialog.board as Board | undefined)?.name} onClose={() => setDialog(null)}>
        <button type="button" className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-secondary" onClick={() => setDialog({ kind: "board-rename", board: dialog.board })}>
          {t("Renommer")}
        </button>
        <button type="button" className="block w-full rounded-lg px-2 py-2 text-left text-sm text-danger hover:bg-secondary" onClick={() => setDialog({ kind: "board-delete", board: dialog.board })}>
          {t("Supprimer")}
        </button>
      </Dialog>
      <Dialog open={kind === "board-delete"} title={t("Supprimer le tableau ?")} onClose={() => setDialog(null)}>
        <p className="text-sm">{t("« {name} », ses catégories, sous-catégories et comptes seront définitivement supprimés.", { name: (dialog.board as Board | undefined)?.name || "" })}</p>
        <div className="mt-3 flex gap-2">
          <button type="button" className="h-9 rounded-[10px] border border-border px-4 text-sm" onClick={() => setDialog(null)}>
            {t("Annuler")}
          </button>
          <button type="button" className="h-9 rounded-[10px] bg-danger px-4 text-sm font-semibold text-white" onClick={() => props.onBoard("delete", "", dialog.board as Board)}>
            {t("Supprimer")}
          </button>
        </div>
      </Dialog>
      <Dialog open={kind === "group"} title={(dialog.parent as Group | null) ? t("Nouvelle sous-catégorie") : t("Nouvelle catégorie")} onClose={() => setDialog(null)}>
        <input value={text} placeholder={(dialog.parent as Group | null) ? t("ex. TikTok, Instagram") : t("ex. iPhone 1")} onChange={(event) => setText(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
        <p className="mt-1 text-xs text-muted-foreground">{t("Nom")}</p>
        {props.error ? <p className="mt-2 text-sm text-danger">{props.error}</p> : null}
        <button type="button" className="mt-3 h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white" onClick={() => props.onGroup(text.trim(), (dialog.parent as Group | null) || null)}>
          {t("Enregistrer")}
        </button>
      </Dialog>
      <Dialog open={kind === "delete-group"} title={t("Êtes-vous sûr de vouloir supprimer ? « {name} » et tout son contenu seront supprimés.", { name: (dialog.group as Group | undefined)?.name || "" })} onClose={() => setDialog(null)}>
        <div className="flex gap-2">
          <button type="button" className="h-9 rounded-[10px] border border-border px-4 text-sm" onClick={() => setDialog(null)}>
            {t("Non")}
          </button>
          <button type="button" className="h-9 rounded-[10px] bg-danger px-4 text-sm font-semibold text-white" onClick={() => props.onDeleteGroup(dialog.group as Group)}>
            {t("Oui")}
          </button>
        </div>
      </Dialog>
      <Dialog open={kind === "delete-account"} title={t("« {handle} » sera supprimé.", { handle: (dialog.account as Account | undefined)?.handle || "" })} onClose={() => setDialog(null)}>
        <div className="flex gap-2">
          <button type="button" className="h-9 rounded-[10px] border border-border px-4 text-sm" onClick={() => setDialog(null)}>
            {t("Non")}
          </button>
          <button type="button" className="h-9 rounded-[10px] bg-danger px-4 text-sm font-semibold text-white" onClick={() => props.onDeleteAccount(dialog.account as Account)}>
            {t("Oui")}
          </button>
        </div>
      </Dialog>
      <Dialog open={kind === "delete-workspace"} title={t("Supprimer l'espace")} onClose={() => setDialog(null)}>
        <div className="flex gap-2">
          <button type="button" className="h-9 rounded-[10px] border border-border px-4 text-sm" onClick={() => setDialog(null)}>
            {t("Non")}
          </button>
          <button type="button" className="h-9 rounded-[10px] bg-danger px-4 text-sm font-semibold text-white" onClick={props.onDeleteWorkspace}>
            {t("Oui")}
          </button>
        </div>
      </Dialog>
      <Dialog open={kind === "add-column"} title={t("Nom de la colonne")} onClose={() => setDialog(null)}>
        {dialog.step !== 2 ? (
          <div className="space-y-2">
            {(["text", "link", "status"] as ColumnType[]).map((type) => (
              <button key={type} type="button" className="block w-full rounded-lg border border-border px-3 py-2 text-left text-sm" onClick={() => { setColType(type); setDialog({ ...dialog, step: 2, colType: type }); }}>
                {type === "text" ? t("Texte") : type === "link" ? t("Lien") : t("Statut")}
              </button>
            ))}
            <p className="text-xs text-muted-foreground">{colType === "status" ? t("Vous pourrez configurer ses statuts depuis une cellule.") : t("Le type détermine l'éditeur utilisé dans chaque cellule.")}</p>
          </div>
        ) : (
          <div>
            <input value={text} placeholder={t("Nom de la colonne")} onChange={(event) => setText(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
            {props.error ? <p className="mt-2 text-sm text-danger">{props.error}</p> : null}
            <button
              type="button"
              className="mt-3 h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white"
              onClick={() => {
                const group = dialog.group as Group;
                const type = (dialog.colType as ColumnType) || "text";
                props.onAddColumn(group, (dialog.columnKind as "account" | "category") || "account", type, text.trim()).catch((err) => setLinkError(err instanceof Error ? t(err.message) : t("Impossible d'ajouter la colonne. Réessayez.")));
              }}
            >
              {t("Enregistrer")}
            </button>
            {linkError ? <p className="mt-2 text-sm text-danger">{linkError}</p> : null}
          </div>
        )}
      </Dialog>
      <Dialog open={kind === "link"} title={t("Lien")} onClose={() => setDialog(null)}>
        <label className="block text-sm">{t("Écrire ou coller un lien")}</label>
        <input value={linkUrl} placeholder={t("https://")} onChange={(event) => setLinkUrl(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3" />
        <label className="mt-3 block text-sm">{t("Texte à afficher")}</label>
        <input value={linkText} onChange={(event) => setLinkText(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3" />
        {linkError ? <p className="mt-2 text-sm text-danger">{linkError}</p> : null}
        <button
          type="button"
          className="mt-3 h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white"
          onClick={async () => {
            const normalized = normalizeLink(linkUrl);
            if (!normalized) return setLinkError(t("Saisissez un lien HTTP ou HTTPS valide."));
            const account = dialog.account as Account;
            const column = dialog.column as ColumnDef | undefined;
            const key = dialog.nameColumn ? "name" : column?.id;
            if (!key) return;
            await api(`/api/accounts/social-accounts/${account.id}`, { method: "PATCH", body: { values: { [key]: { url: normalized, text: linkText } } } });
            setDialog(null);
            window.location.reload();
          }}
        >
          {t("Enregistrer")}
        </button>
      </Dialog>
      <Dialog open={kind === "notes"} title={t("Notes")} onClose={() => setDialog(null)}>
        <textarea value={note} placeholder={t("Ajouter une note…")} onChange={(event) => setNote(event.target.value)} className="min-h-32 w-full rounded-lg border border-border bg-background p-3 text-sm" />
        <button
          type="button"
          className="mt-3 h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white"
          onClick={async () => {
            const account = dialog.account as Account;
            const column = dialog.column as ColumnDef;
            await api(`/api/accounts/social-accounts/${account.id}`, { method: "PATCH", body: { values: { [column.id]: { text: note, color: "slate" } } } });
            setDialog(null);
            window.location.reload();
          }}
        >
          {t("Enregistrer")}
        </button>
      </Dialog>
      <Dialog open={kind === "status"} title={t("Statut")} onClose={() => setDialog(null)}>
        <StatusPicker dialog={dialog} t={t} setDialog={setDialog} />
      </Dialog>
      <Dialog open={kind === "status-edit"} title={t("Modifier les statuts")} subtitle={t("Options partagées pour cette colonne dans tous les espaces de travail de l'équipe.")} onClose={() => setDialog(null)}>
        <div className="space-y-2">
          {draftOptions.map((option, index) => (
            <div key={option.id} className="flex items-center gap-2">
              <input value={option.label} onChange={(event) => setDraftOptions((rows) => rows.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))} className="h-9 flex-1 rounded-lg border border-border bg-background px-2" />
              <select value={option.color} onChange={(event) => setDraftOptions((rows) => rows.map((item, i) => (i === index ? { ...item, color: event.target.value } : item)))} className="h-9 rounded-lg border border-border bg-background">
                {TAG_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {color}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => setDraftOptions((rows) => rows.filter((_, i) => i !== index))}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => setDraftOptions((rows) => [...rows, { id: `st_${Date.now()}`, label: "", color: "slate" }])}>
            {t("Ajouter un statut")}
          </button>
          {linkError ? <p className="text-sm text-danger">{linkError}</p> : null}
          <div className="flex gap-2">
            <button type="button" className="h-9 rounded-[10px] border border-border px-4 text-sm" onClick={() => setDialog(null)}>
              {t("Annuler")}
            </button>
            <button
              type="button"
              className="h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white"
              onClick={() => {
                props.onSaveOptions(String(dialog.columnName || "Statut"), draftOptions, { group: dialog.group as Group | undefined, columnId: dialog.columnId as string | undefined, kind: String(dialog.scope || "shared") }).catch((err) => setLinkError(err instanceof Error ? t(err.message) : t("Chaque statut doit avoir un nom unique et non vide.")));
              }}
            >
              {t("Enregistrer")}
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function StatusPicker({
  dialog,
  t,
  setDialog,
}: {
  dialog: Record<string, unknown>;
  t: (text: string, vars?: Record<string, string | number>) => string;
  setDialog: (value: Record<string, unknown> | null) => void;
}) {
  const column = dialog.column as ColumnDef | undefined;
  const group = dialog.group as Group | undefined;
  const account = dialog.account as Account | undefined;
  const scope = String(dialog.scope || "shared");
  const options = scope === "name" ? group?.name_column.options || [] : scope === "category-value" ? column?.options || DEFAULT_STATUSES : column?.name === "Statut" || !column?.options?.length ? DEFAULT_STATUSES : column.options || [];
  async function choose(id: string) {
    if (account && column) {
      await api(`/api/accounts/social-accounts/${account.id}`, { method: "PATCH", body: { values: { [scope === "name" ? "name" : column.id]: id } } });
    }
    if (!account && group && column && scope === "category-value") {
      await api(`/api/accounts/groups/${group.id}`, { method: "PATCH", body: { category_fields: { ...group.category_fields, [column.id]: id } } });
    }
    setDialog(null);
    window.location.reload();
  }
  return (
    <div>
      {options.length === 0 ? <p className="text-sm text-muted-foreground">{t("Aucun statut disponible.")}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => (
          <button key={option.id} type="button" className={`rounded-full px-2 py-1 text-xs text-white ${COLOR_BG[option.color] || "bg-slate-500"}`} onClick={() => choose(option.id)}>
            {KNOWN.has(option.label) ? t(option.label) : option.label}
          </button>
        ))}
      </div>
      <button type="button" className="mt-3 text-sm" onClick={() => choose("")}>
        {t("Sans statut")}
      </button>
      <button
        type="button"
        className="mt-3 block text-sm font-semibold text-primary"
        onClick={() => setDialog({ kind: "status-edit", columnName: column?.name || "Statut", options, scope: scope === "name" ? "name" : scope === "category-value" ? "category" : "shared", group, columnId: column?.id })}
      >
        {t("Modifier les statuts")}
      </button>
    </div>
  );
}
