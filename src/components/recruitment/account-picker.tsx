"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/components/providers";
import { Button, Dialog, Field, TextInput } from "@/components/ui";

export const ACCOUNT_KEY = "roster_recruitment_account";

type Account = { id: string; name: string };

export function RecruitmentAccountPicker({
  editable,
  onChange,
}: {
  editable: boolean;
  onChange: (id: string) => void;
}) {
  const { t } = useI18n();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState("default");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  function load() {
    setLoading(true);
    setError("");
    api<{ items: Account[] }>("/api/crm/accounts")
      .then((data) => {
        setAccounts(data.items);
        const saved = localStorage.getItem(ACCOUNT_KEY) || "default";
        const id = saved === "default" || data.items.some((item) => item.id === saved) ? saved : "default";
        setSelected(id);
        onChange(id);
      })
      .catch(() => setError(t("Impossible de charger les comptes.")))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choose(id: string) {
    setSelected(id);
    localStorage.setItem(ACCOUNT_KEY, id);
    onChange(id);
  }

  const shown = more ? accounts : accounts.slice(0, 50);

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label={t("Compte de recrutement")}>
        {loading ? <p className="text-sm text-muted-foreground">{t("Chargement des comptes…")}</p> : null}
        {error ? (
          <p className="text-sm text-danger">
            {error}{" "}
            <button type="button" className="font-semibold underline" onClick={load}>{t("Réessayer")}</button>
          </p>
        ) : null}
        {!loading && !error ? (
          <select className="h-10 w-full rounded-[10px] border border-border bg-transparent px-3 text-sm" value={selected} onChange={(event) => choose(event.target.value)}>
            <option value="default">{t("Compte de recrutement 1")}</option>
            {shown.map((account) => (
              <option key={account.id} value={account.id}>{account.name}</option>
            ))}
          </select>
        ) : null}
        {accounts.length > 50 && !more ? (
          <button type="button" className="mt-1 text-xs font-semibold text-primary" onClick={() => setMore(true)}>{t("Afficher plus de comptes")}</button>
        ) : null}
      </Field>
      {editable ? (
        <Button type="button" variant="secondary" onClick={() => { setOpen(true); setCreateError(""); setName(""); }}>
          {t("Ajouter un compte")}
        </Button>
      ) : null}
      <Dialog open={open} title={t("Nouveau compte de recrutement")} subtitle={t("Ce compte aura son propre tableau de bord, son pipeline et ses leads.")} onClose={() => setOpen(false)}>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setCreating(true);
            setCreateError("");
            try {
              const row = await api<Account>("/api/functions/crmLeadAccess", { body: { action: "createAccount", name } });
              setAccounts((rows) => [...rows, row]);
              choose(row.id);
              setOpen(false);
            } catch (err) {
              setCreateError(err instanceof Error && err.message ? t(err.message) : t("Impossible de créer le compte."));
            } finally {
              setCreating(false);
            }
          }}
        >
          <Field label={t("Nom du compte")}>
            <TextInput value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Compte de recrutement 2")} />
          </Field>
          {createError ? <p className="text-sm text-danger">{createError}</p> : null}
          <Button type="submit" disabled={creating}>{creating ? t("Création…") : t("Créer le compte")}</Button>
        </form>
      </Dialog>
    </div>
  );
}
