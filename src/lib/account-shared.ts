export const GROUP_COLORS = ["red", "orange", "amber", "green", "blue", "violet", "pink"] as const;
export const TAG_COLORS = ["slate", "red", "orange", "amber", "green", "blue", "violet", "pink"] as const;

export type ColumnType = "text" | "link" | "status";
export type StatusOption = { id: string; label: string; color: string };
export type ColumnDef = { id: string; name: string; type: ColumnType; width: number; options?: StatusOption[] };
export type NameColumn = { hidden: boolean; type: ColumnType; options?: StatusOption[] };

export const DEFAULT_STATUSES: StatusOption[] = [
  { id: "demande", label: "Demandé", color: "amber" },
  { id: "coupe", label: "Coupé", color: "blue" },
  { id: "termine", label: "Terminé", color: "green" },
  { id: "cta_non", label: "CTA non effectué", color: "orange" },
  { id: "cta_prive", label: "CTA effectué - Privé", color: "blue" },
  { id: "banni", label: "Banni", color: "red" },
];

export const COLOR_BG: Record<string, string> = {
  none: "bg-slate-400",
  slate: "bg-slate-500",
  red: "bg-red-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  green: "bg-green-500",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  pink: "bg-pink-500",
};

export const COLOR_TEXT: Record<string, string> = {
  none: "text-slate-500",
  slate: "text-slate-500",
  red: "text-red-500",
  orange: "text-orange-500",
  amber: "text-amber-500",
  green: "text-green-600",
  blue: "text-blue-500",
  violet: "text-violet-500",
  pink: "text-pink-500",
};

export const COLOR_BORDER: Record<string, string> = {
  none: "border-slate-400",
  slate: "border-slate-500",
  red: "border-red-500",
  orange: "border-orange-500",
  amber: "border-amber-500",
  green: "border-green-500",
  blue: "border-blue-500",
  violet: "border-violet-500",
  pink: "border-pink-500",
};

export function defaultColumns(): ColumnDef[] {
  return [
    { id: "col_statut", name: "Statut", type: "status", width: 128 },
    { id: "col_lien", name: "Lien", type: "link", width: 128 },
    { id: "col_notes", name: "Notes", type: "text", width: 128 },
  ];
}

export function defaultNameColumn(): NameColumn {
  return { hidden: false, type: "text" };
}

export function isLockedColumn(column: ColumnDef) {
  return column.id === "col_statut" || column.id === "col_lien" || column.id === "col_notes";
}

export function asColumns(value: unknown): ColumnDef[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const row = item as Partial<ColumnDef>;
      const type: ColumnType = row.type === "link" || row.type === "status" || row.type === "text" ? row.type : "text";
      const width = Math.min(480, Math.max(80, Number(row.width) || 128));
      return {
        id: String(row.id || ""),
        name: String(row.name || ""),
        type,
        width,
        options: Array.isArray(row.options) ? row.options.filter(isStatus).map(asStatus) : undefined,
      };
    })
    .filter((column) => column.id && column.name);
}

function isStatus(value: unknown): value is StatusOption {
  return Boolean(value && typeof value === "object" && "id" in value && "label" in value);
}

function asStatus(value: StatusOption): StatusOption {
  return { id: String(value.id), label: String(value.label), color: String(value.color || "slate") };
}

export function asOptions(value: unknown): StatusOption[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isStatus).map(asStatus);
}

export function asNameColumn(value: unknown): NameColumn {
  const row = value && typeof value === "object" ? (value as Partial<NameColumn>) : {};
  const type: ColumnType = row.type === "link" || row.type === "status" || row.type === "text" ? row.type : "text";
  return { hidden: Boolean(row.hidden), type, options: asOptions(row.options) };
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export function textCell(value: unknown): { text: string; color: string } {
  if (value && typeof value === "object" && "text" in value) {
    const row = value as { text?: unknown; color?: unknown };
    return { text: String(row.text || ""), color: String(row.color || "slate") };
  }
  return { text: value == null ? "" : String(value), color: "slate" };
}

export function linkCell(value: unknown): { url: string; text: string } {
  if (value && typeof value === "object") {
    const row = value as { url?: unknown; text?: unknown };
    return { url: String(row.url || ""), text: String(row.text || "") };
  }
  return { url: "", text: "" };
}

export function normalizeLink(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProto);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function cellDisplay(column: { name: string; type: ColumnType }, value: unknown, statusLabel?: string): string {
  if (column.name === "Notes" && column.type === "text") return textCell(value).text;
  if (column.type === "status") return statusLabel || "";
  if (column.type === "link") {
    const link = linkCell(value);
    return link.text || link.url;
  }
  return textCell(value).text;
}
