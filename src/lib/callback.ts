/** Only an in-app path. Never another address. */
export function safeCallback(value: string | null | undefined, fallback = "/app/recrutement"): string {
  if (!value) return fallback;
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.includes("://") || value.includes("\\")) return fallback;
  return value;
}
