"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/i18n";
import { useI18n } from "@/components/providers";

type ApiKeyItem = {
  id: string;
  name: string;
  prefix: string;
  last_used_at: string | null;
  created_at: string;
};

const MCP_URL = "https://roster-lilac.vercel.app/api/mcp";

export function ApiKeys() {
  const { t, lang } = useI18n();
  const [items, setItems] = useState<ApiKeyItem[]>([]);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ items: ApiKeyItem[] }>("/api/api-keys")
      .then((data) => setItems(data.items))
      .catch((err: Error) => setError(t(err.message)));
  }, [t]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setCopied(false);
    try {
      const created = await api<ApiKeyItem & { key: string }>("/api/api-keys", { body: { name } });
      setSecret(created.key);
      setName("");
      setItems((current) => [{ id: created.id, name: created.name, prefix: created.prefix, last_used_at: created.last_used_at, created_at: created.created_at }, ...current]);
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Erreur réseau"));
    }
  }

  async function revoke(id: string) {
    if (!window.confirm(t("Révoquer cette clé ?"))) return;
    setError("");
    try {
      await api(`/api/api-keys/${id}/revoke`, { method: "POST", body: {} });
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Erreur réseau"));
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(secret);
    setCopied(true);
  }

  return (
    <section className="mt-4 rounded-xl border border-border p-4">
      <h2 className="text-sm font-medium">{t("Clés API")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{t("Une clé permet à un assistant de se connecter à votre compte Roster. Elle n'est affichée qu'une seule fois.")}</p>
      <p className="mt-2 text-sm text-muted-foreground">{t("Connectez le client à {url} avec l'en-tête Authorization: Bearer, ou X-API-Key.", { url: MCP_URL })}</p>
      <form onSubmit={create} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={name}
          placeholder={t("Ex : Assistant")}
          aria-label={t("Nom de la clé")}
          onChange={(event) => setName(event.target.value)}
          className="h-10 flex-1 rounded-lg border border-border bg-background px-3"
        />
        <button className="h-10 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white">{t("Créer une clé")}</button>
      </form>
      {secret ? (
        <div className="mt-4 rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-sm font-medium">{t("Copiez cette clé maintenant. Elle ne sera plus affichée.")}</p>
          <p className="mt-2 break-all font-mono text-sm">{secret}</p>
          <button type="button" onClick={copy} className="mt-2 h-9 rounded-[10px] border border-border px-4 text-sm font-semibold">
            {copied ? t("Clé copiée") : t("Copier")}
          </button>
        </div>
      ) : null}
      {items.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("Aucune clé API")}</p> : null}
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold">{item.name}</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {t("Préfixe")} {item.prefix}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("Créée le")} {formatDateTime(item.created_at, lang)}
                {" · "}
                {t("Dernière utilisation")} {item.last_used_at ? formatDateTime(item.last_used_at, lang) : t("Jamais utilisée")}
              </p>
            </div>
            <button type="button" onClick={() => revoke(item.id)} className="h-9 rounded-[10px] border border-border px-4 text-sm font-semibold text-danger">
              {t("Révoquer")}
            </button>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
    </section>
  );
}
