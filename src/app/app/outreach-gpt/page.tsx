"use client";

import { Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "@/components/app-shell";
import { PlanGate } from "@/components/plan-gate";
import { useI18n } from "@/components/providers";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";

type Reply = { angle?: string; bubbles?: string[] };
type Msg = { excerpt?: string; feedback?: string; improved_message?: string };
type Result = {
  content_type?: string;
  answer?: string;
  readable?: boolean;
  last_sender?: string;
  blocked?: boolean;
  block_reason?: string;
  stage?: string;
  reading?: string;
  turn_explanation?: string;
  questions?: string[];
  replies?: Reply[];
  next_step?: string;
  messages?: Msg[];
};

export default function Page() {
  const user = useCurrentUser();
  return <PlanGate user={user} feature="recrutement"><Coach /></PlanGate>;
}

function Coach() {
  const { t, lang } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [side, setSide] = useState("auto");
  const [role, setRole] = useState("agency");
  const [context, setContext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  function clearResult() {
    setResult(null);
    setError("");
  }
  function takeFile(next: File | null) {
    if (next && (!["image/png", "image/jpeg", "image/webp"].includes(next.type) || next.size > 8 * 1024 * 1024)) {
      setError(t("Choisissez une image PNG, JPG ou WebP de 8 Mo maximum."));
      return;
    }
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : "");
    clearResult();
  }

  const status = !result?.readable
    ? t("Capture non exploitable")
    : result.content_type === "profile"
      ? t("Analyse du profil")
      : result.last_sender === "incoming"
        ? t("À vous de répondre")
        : result.last_sender === "outgoing"
          ? t("En attente de sa réponse")
          : t("Tour de réponse incertain");

  return (
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-semibold"><Sparkles className="h-6 w-6" /> {t("Outreach GPT")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("Importez une capture de profil ou de conversation, posez une question, ou combinez les deux. Votre coach Agency ou Model vous accompagne.")}</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border p-4">
          <label className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-border p-6 text-center text-sm">
            <span className="font-semibold">{t("Importer une capture")}</span>
            <span className="text-muted-foreground">{t("Profil ou conversation · cliquez pour choisir une image")}</span>
            <span className="text-xs text-muted-foreground">{t("PNG, JPG, WebP · 8 Mo max · facultatif")}</span>
            <input disabled={busy} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => takeFile(event.target.files?.[0] || null)} />
          </label>
          {file ? (
            <div className="mt-3 flex items-center gap-2">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="h-16 w-16 rounded object-cover" />
              ) : null}
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
              <button type="button" disabled={busy} onClick={() => takeFile(null)}><X className="h-4 w-4" /></button>
            </div>
          ) : null}
          <p className="mt-2 text-xs text-muted-foreground">{t("Stockage privé. Masquez les informations personnelles inutiles avant l'import.")}</p>
          {file ? (
            <div className="mt-3">
              <p className="text-sm font-medium">{t("Mes messages sont")}</p>
              <div className="mt-1 flex gap-2 text-sm">
                {[["auto", "Détection automatique"], ["right", "À droite"], ["left", "À gauche"]].map(([id, label]) => (
                  <button key={id} type="button" disabled={busy} className={`rounded-full px-3 py-1 ${side === id ? "bg-primary text-white" : "bg-secondary"}`} onClick={() => { setSide(id); clearResult(); }}>{t(label)}</button>
                ))}
              </div>
            </div>
          ) : null}
          <p className="mt-3 text-sm font-medium">{t("I am :")}</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {["agency", "model"].map((id) => (
              <button key={id} type="button" disabled={busy} className={`h-10 rounded-[10px] border ${role === id ? "border-primary bg-primary text-white" : "border-border"}`} onClick={() => { setRole(id); clearResult(); }}>{id === "agency" ? "Agency" : "Model"}</button>
            ))}
          </div>
          <label className="mt-3 block text-sm font-medium">
            {t("Votre question ou contexte")}
            <textarea
              disabled={busy}
              maxLength={4000}
              value={context}
              placeholder={t("Posez votre question ou collez une image ici…")}
              onChange={(event) => setContext(event.target.value)}
              onPaste={(event) => {
                const text = event.clipboardData.getData("text");
                if (text) return;
                const image = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"));
                if (image) { event.preventDefault(); takeFile(image); }
              }}
              className="mt-1 h-32 w-full rounded-lg border border-border bg-transparent p-3 text-sm"
            />
          </label>
          <p className="text-xs text-muted-foreground">{t("Une image seule ou une question seule suffit. Les informations manquantes utilisent des [placeholders] à compléter avant envoi.")}</p>
          {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
          <Button className="mt-3" type="button" disabled={busy || (!file && !context.trim())} onClick={async () => {
            setBusy(true);
            setError("");
            try {
              let imageUrl = "";
              if (file) {
                const form = new FormData();
                form.set("file", file);
                const saved = await api<{ file_uri: string }>("/api/files", { form });
                const signed = await api<{ url: string }>(`/api/files/${saved.file_uri}`, { body: { expires_in: 600 } });
                imageUrl = signed.url;
              }
              const data = await api<Result>("/api/functions/analyzeOutreach", { body: { image_url: imageUrl, own_role: role, own_side: side, language: lang, context } });
              setResult(data);
            } catch (err) {
              setError(err instanceof Error && err.message ? t(err.message) : t("L'analyse a échoué. Veuillez réessayer."));
            } finally {
              setBusy(false);
            }
          }}>{busy ? t("Réflexion en cours…") : t("Envoyer au coach")}</Button>
        </section>
        <section>
          {!result && !busy ? <div className="rounded-xl border border-dashed border-border p-8 text-sm text-muted-foreground">{t("Importez une image ou posez une question. La réponse du coach apparaîtra ici.")}</div> : null}
          {busy ? <p className="text-sm text-muted-foreground">{t("Le coach analyse votre demande…")}</p> : null}
          {result?.content_type === "question" ? (
            <article className="rounded-xl border border-border p-4">
              <h2 className="font-semibold">{t("Réponse du coach")}</h2>
              <Markdown text={result.answer || ""} />
            </article>
          ) : null}
          {result && result.content_type !== "question" ? (
            <div className="space-y-3">
              <article className="rounded-xl border border-border p-4 whitespace-pre-wrap"><h2 className="font-semibold">{t("Étape")}</h2><p>{result.stage}</p><h2 className="mt-3 font-semibold">{t("Lecture")}</h2><p>{result.reading}</p></article>
              <article className="rounded-xl bg-secondary p-4 whitespace-pre-wrap"><p className="font-semibold">{status}</p><p className="mt-1 text-sm">{result.turn_explanation}</p></article>
              {result.questions && result.questions.length > 0 ? (
                <article className="rounded-xl border border-border p-4">
                  <h2 className="font-semibold">{t("Points à clarifier")}</h2>
                  <ul className="mt-2 list-disc pl-5 text-sm">{result.questions.map((item) => <li key={item}>{item}</li>)}</ul>
                  <p className="mt-2 text-xs text-muted-foreground">{t("Ajoutez ces précisions dans le contexte ou importez une capture plus lisible, puis relancez l'analyse.")}</p>
                </article>
              ) : null}
              <article className="rounded-xl border border-primary p-4">
                <h2 className="font-semibold">{t("Réponses")}</h2>
                {(result.replies || []).length === 0 ? <p className="mt-2 whitespace-pre-wrap text-sm">{result.block_reason || result.turn_explanation || t("Aucune réponse proposée pour cette capture.")}</p> : null}
                {(result.replies || []).map((reply, index) => (
                  <div key={index} className="mt-3">
                    <p className="text-sm font-semibold">{t("Version {n} · {angle}", { n: index + 1, angle: reply.angle || "" })}</p>
                    {(reply.bubbles || []).map((bubble) => <p key={bubble} className="mt-1 select-text whitespace-pre-wrap rounded-lg bg-secondary p-2 text-sm">{bubble}</p>)}
                  </div>
                ))}
                <p className="mt-3 text-xs text-muted-foreground">{t("Remplacez les [placeholders] par des informations réelles et autorisées, puis relisez avant envoi. Aucun message n'est envoyé automatiquement.")}</p>
              </article>
              <article className="rounded-xl border border-border p-4 whitespace-pre-wrap"><h2 className="font-semibold">{t("Suite")}</h2><p>{result.next_step}</p></article>
              {result.messages && result.messages.length > 0 ? (
                <article className="rounded-xl border border-border p-4">
                  <h2 className="font-semibold">{t("Feedback sur vos messages")}</h2>
                  {result.messages.map((item, index) => (
                    <div key={index} className="mt-3 text-sm">
                      <blockquote className="border-l-2 border-border pl-2 whitespace-pre-wrap">{item.excerpt}</blockquote>
                      <p className="mt-1 whitespace-pre-wrap">{item.feedback}</p>
                      {item.improved_message ? <p className="mt-1 whitespace-pre-wrap"><span className="font-semibold">{t("Amélioration possible :")}</span> {item.improved_message}</p> : null}
                    </div>
                  ))}
                </article>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function Markdown({ text }: { text: string }) {
  return (
    <div className="mt-2 space-y-2 whitespace-pre-wrap text-sm">
      {text.split(/\n{2,}/).map((block) => {
        if (block.trim().startsWith("- ") || block.trim().startsWith("* ")) {
          return <ul key={block} className="list-disc pl-5">{block.split("\n").map((line) => <li key={line}>{inline(line.replace(/^[-*] /, ""))}</li>)}</ul>;
        }
        return <p key={block}>{inline(block)}</p>;
      })}
    </div>
  );
}

function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => part.startsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : <span key={index}>{part}</span>);
}
