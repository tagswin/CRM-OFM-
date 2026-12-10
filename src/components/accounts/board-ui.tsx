"use client";

import { useEffect, useMemo, useState } from "react";
import { cellDisplay, type ColumnDef } from "@/lib/account-shared";
import { api } from "@/lib/api";
import { formatDateTime, type Lang } from "@/lib/i18n";
import { displayName, type PublicUser } from "@/lib/user-public";
import { Dialog } from "@/components/ui";

export type HideState = { groups: string[]; categories: string[]; tags: string[]; managers: string[] };

export type BoardAccount = { id: string; group_id: string; handle: string; manager_id: string | null; values: Record<string, unknown> };
export type BoardGroup = { id: string; parent_id: string | null; name: string; columns: ColumnDef[] };

const EMPTY_HIDE: HideState = { groups: [], categories: [], tags: [], managers: [] };

export function loadHide(): HideState {
  if (typeof localStorage === "undefined") return EMPTY_HIDE;
  try {
    const raw = JSON.parse(localStorage.getItem("roster_accounts_hide") || "{}") as Partial<HideState>;
    return {
      groups: Array.isArray(raw.groups) ? raw.groups : [],
      categories: Array.isArray(raw.categories) ? raw.categories : [],
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      managers: Array.isArray(raw.managers) ? raw.managers : [],
    };
  } catch {
    return EMPTY_HIDE;
  }
}

export function saveHide(hide: HideState) {
  localStorage.setItem("roster_accounts_hide", JSON.stringify(hide));
}

export function isFiltering(search: string, managers: string[], hide: HideState) {
  return Boolean(search.trim()) || managers.length > 0 || hide.tags.length > 0 || hide.managers.length > 0;
}

export function accountVisible(account: BoardAccount, group: BoardGroup | undefined, search: string, managers: string[], hide: HideState) {
  if (!group) return false;
  if (hide.categories.includes(account.group_id)) return false;
  if (hide.managers.includes(account.manager_id || "none")) return false;
  for (const column of group.columns) {
    if (column.type !== "status") continue;
    const id = account.values[column.id];
    if (typeof id === "string" && hide.tags.includes(`${column.name}:${id}`)) return false;
  }
  if (managers.length > 0 && !managers.includes(account.manager_id || "none")) return false;
  const query = search.trim().toLowerCase();
  if (!query) return true;
  const blob = [account.handle, ...group.columns.map((column) => cellDisplay(column, account.values[column.id]))].join(" ").toLowerCase();
  return blob.includes(query);
}

type Activity = {
  id: string;
  group_id: string;
  ancestor_ids: string[];
  type: string;
  event_type: string;
  message: string;
  file_uri: string | null;
  file_name: string | null;
  actor_name: string;
  target_name: string;
  created_at: string;
};

export function BoardToolbar(props: {
  t: (text: string, vars?: Record<string, string | number>) => string;
  members: { id: string; nickname: string; full_name: string; email: string }[];
  groups: BoardGroup[];
  search: string;
  setSearch: (value: string) => void;
  managerFilter: string[];
  setManagerFilter: (value: string[]) => void;
  hide: HideState;
  setHide: (value: HideState) => void;
  statusTags: { key: string; label: string }[];
}) {
  const { t } = props;
  const [open, setOpen] = useState<"manager" | "hide" | null>(null);
  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <input value={props.search} onChange={(event) => props.setSearch(event.target.value)} placeholder={t("Rechercher un compte ou une catégorie")} className="h-9 min-w-[220px] flex-1 rounded-[10px] border border-border bg-transparent px-3 text-sm" />
      <div className="relative">
        <button type="button" className="h-9 rounded-[10px] border border-border px-3 text-sm" onClick={() => setOpen(open === "manager" ? null : "manager")}>{t("Manager")}</button>
        {open === "manager" ? (
          <div className="absolute z-20 mt-1 w-56 rounded-xl border border-border bg-card p-2 shadow-lg">
            {[{ id: "none", label: t("Sans manager") }, ...props.members.map((member) => ({ id: member.id, label: displayName(member as PublicUser) }))].map((item) => (
              <label key={item.id} className="flex items-center gap-2 px-2 py-1 text-sm">
                <input type="checkbox" checked={props.managerFilter.includes(item.id)} onChange={() => props.setManagerFilter(toggle(props.managerFilter, item.id))} />
                {item.label}
              </label>
            ))}
          </div>
        ) : null}
      </div>
      <div className="relative">
        <button type="button" className="h-9 rounded-[10px] border border-border px-3 text-sm" onClick={() => setOpen(open === "hide" ? null : "hide")}>{t("Masquer")}</button>
        {open === "hide" ? (
          <div className="absolute right-0 z-20 mt-1 max-h-80 w-64 overflow-auto rounded-xl border border-border bg-card p-2 shadow-lg">
            <p className="px-2 text-xs font-semibold uppercase text-muted-foreground">{t("Groupes")}</p>
            {props.groups.filter((group) => !group.parent_id).map((group) => (
              <label key={group.id} className="flex items-center gap-2 px-2 py-1 text-sm">
                <input type="checkbox" checked={props.hide.groups.includes(group.id)} onChange={() => props.setHide({ ...props.hide, groups: toggle(props.hide.groups, group.id) })} />
                {group.name}
              </label>
            ))}
            <p className="mt-2 px-2 text-xs font-semibold uppercase text-muted-foreground">{t("Catégories")}</p>
            {props.groups.filter((group) => group.parent_id).map((group) => (
              <label key={group.id} className="flex items-center gap-2 px-2 py-1 text-sm">
                <input type="checkbox" checked={props.hide.categories.includes(group.id)} onChange={() => props.setHide({ ...props.hide, categories: toggle(props.hide.categories, group.id) })} />
                {group.name}
              </label>
            ))}
            <p className="mt-2 px-2 text-xs font-semibold uppercase text-muted-foreground">{t("Tags")}</p>
            {props.statusTags.map((tag) => (
              <label key={tag.key} className="flex items-center gap-2 px-2 py-1 text-sm">
                <input type="checkbox" checked={props.hide.tags.includes(tag.key)} onChange={() => props.setHide({ ...props.hide, tags: toggle(props.hide.tags, tag.key) })} />
                {tag.label}
              </label>
            ))}
            <p className="mt-2 px-2 text-xs font-semibold uppercase text-muted-foreground">{t("Managers")}</p>
            {[{ id: "none", label: t("Sans manager") }, ...props.members.map((member) => ({ id: member.id, label: displayName(member as PublicUser) }))].map((item) => (
              <label key={item.id} className="flex items-center gap-2 px-2 py-1 text-sm">
                <input type="checkbox" checked={props.hide.managers.includes(item.id)} onChange={() => props.setHide({ ...props.hide, managers: toggle(props.hide.managers, item.id) })} />
                {item.label}
              </label>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function SelectionBar(props: {
  count: number;
  t: (text: string, vars?: Record<string, string | number>) => string;
  members: { id: string; nickname: string; full_name: string; email: string }[];
  onManager: (id: string | null) => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  if (props.count === 0) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-border bg-card px-4 py-2 shadow-lg">
      <span className="text-sm font-semibold">{props.count === 1 ? props.t("1 compte sélectionné") : props.t("{n} comptes sélectionnés", { n: props.count })}</span>
      <select className="h-8 rounded-lg border border-border bg-transparent px-2 text-sm" defaultValue="" onChange={(event) => props.onManager(event.target.value || null)}>
        <option value="">{props.t("Manager")}</option>
        <option value="none">{props.t("Sans manager")}</option>
        {props.members.map((member) => (
          <option key={member.id} value={member.id}>{displayName(member as PublicUser)}</option>
        ))}
      </select>
      <button type="button" className="text-sm font-semibold text-danger" onClick={props.onDelete}>{props.t("Supprimer")}</button>
      <button type="button" className="text-sm" onClick={props.onClear}>{props.t("Annuler")}</button>
    </div>
  );
}

export function ActivityButton(props: { t: (text: string) => string; onClick: () => void }) {
  return (
    <button type="button" className="text-sm text-muted-foreground" onClick={props.onClick} title={props.t("Activité")}>
      {props.t("Activité")}
    </button>
  );
}

export function ActivityPanel(props: {
  group: { id: string; name: string; board_id: string } | null;
  onClose: () => void;
  editable: boolean;
  user: PublicUser | null;
  lang: Lang;
  t: (text: string, vars?: Record<string, string | number>) => string;
}) {
  const { t } = props;
  const [tab, setTab] = useState<"file" | "event" | "note">("file");
  const [rows, setRows] = useState<Activity[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!props.group) return;
    api<{ items: Activity[] }>("/api/accounts/activities").then((data) => setRows(data.items)).catch(() => setError(t("Erreur réseau")));
  }, [props.group, t]);
  const visible = useMemo(() => {
    if (!props.group) return [];
    return rows.filter((row) => {
      const ids = Array.isArray(row.ancestor_ids) ? row.ancestor_ids : [];
      return row.group_id === props.group!.id || ids.includes(props.group!.id);
    });
  }, [rows, props.group]);

  async function addNote() {
    if (!props.group || !note.trim()) return;
    const row = await api<Activity>("/api/accounts/activities", {
      body: { group_id: props.group.id, type: "note", message: note.trim(), actor_name: props.user ? displayName(props.user) : "" },
    });
    setRows((list) => [row, ...list]);
    setNote("");
  }
  async function upload(file: File) {
    if (!props.group) return;
    if (file.size > 10 * 1024 * 1024) return setError(t("Le fichier dépasse 10 Mo."));
    const form = new FormData();
    form.set("file", file);
    const saved = await api<{ file_uri: string; file_name: string }>("/api/files", { form });
    const row = await api<Activity>("/api/accounts/activities", {
      body: { group_id: props.group.id, type: "file", file_uri: saved.file_uri, file_name: saved.file_name, actor_name: props.user ? displayName(props.user) : "" },
    });
    setRows((list) => [row, ...list]);
  }
  async function openFile(id: string) {
    const data = await api<{ url: string }>("/api/functions/categoryAttachmentUrl", { body: { activity_id: id } });
    window.open(data.url, "_blank", "noopener");
  }
  function eventText(row: Activity) {
    const name = row.target_name;
    if (row.event_type === "category_added") return t("Catégorie « {name} » ajoutée", { name });
    if (row.event_type === "category_updated") return t("Catégorie « {name} » modifiée", { name });
    if (row.event_type === "category_moved") return t("Catégorie « {name} » déplacée", { name });
    if (row.event_type === "category_deleted") return t("Catégorie « {name} » et son contenu supprimés", { name });
    if (row.event_type === "account_added") return t("Compte {name} ajouté", { name });
    if (row.event_type === "account_updated") return t("Compte {name} modifié", { name });
    if (row.event_type === "account_deleted") return t("Compte {name} supprimé", { name });
    if (row.event_type === "accounts_deleted") return Number(name) > 1 ? t("{n} comptes supprimés", { n: name }) : t("1 compte supprimé");
    if (row.event_type === "column_renamed") {
      const [from, to] = name.split("→");
      return t("Colonne « {from} » renommée en « {to} »", { from, to });
    }
    if (row.event_type === "tag_color") {
      const [tag, n] = name.split("→");
      return t("Couleur du tag « {name} » modifiée pour {n} comptes", { name: tag, n });
    }
    return row.message;
  }
  return (
    <Dialog open={Boolean(props.group)} title={props.group ? t("Activité — {name}", { name: props.group.name }) : ""} onClose={props.onClose}>
      <div className="mb-3 flex gap-2 text-sm">
        {(["file", "event", "note"] as const).map((item) => (
          <button key={item} type="button" className={`rounded-full px-3 py-1 ${tab === item ? "bg-primary text-white" : "bg-secondary"}`} onClick={() => setTab(item)}>
            {item === "file" ? t("Fichiers") : item === "event" ? t("Événements") : t("Notes")}
          </button>
        ))}
      </div>
      {error ? <p className="mb-2 text-sm text-danger">{error}</p> : null}
      {tab === "file" && props.editable ? (
        <input type="file" className="mb-3 text-sm" onChange={(event) => { const file = event.target.files?.[0]; if (file) upload(file).catch((err) => setError(err instanceof Error ? t(err.message) : t("Erreur réseau"))); }} />
      ) : null}
      {tab === "note" && props.editable ? (
        <div className="mb-3 flex gap-2">
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("Ajouter une note…")} className="h-9 flex-1 rounded-[10px] border border-border bg-transparent px-3 text-sm" />
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => addNote().catch(() => setError(t("Erreur réseau")))}>{t("Ajouter")}</button>
        </div>
      ) : null}
      <ul className="max-h-80 space-y-2 overflow-auto text-sm">
        {visible.filter((row) => row.type === tab).length === 0 ? <li className="text-muted-foreground">{t("Aucun élément.")}</li> : null}
        {visible.filter((row) => row.type === tab).map((row) => (
          <li key={row.id} className="rounded-lg border border-border px-3 py-2">
            <p>{row.type === "event" ? eventText(row) : row.type === "file" ? row.file_name : row.message}</p>
            <p className="text-xs text-muted-foreground">{row.actor_name} · {formatDateTime(row.created_at, props.lang)}</p>
            {row.type === "file" ? (
              <button type="button" className="text-xs font-semibold text-primary" onClick={() => openFile(row.id).catch(() => setError(t("Fichier introuvable")))}>{t("Ouvrir")}</button>
            ) : null}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
