import { readFileSync } from "fs";
import path from "path";
import type { User } from "@prisma/client";

function loadPrompt(name: string) {
  const file = readFileSync(path.join(process.cwd(), "base44/functions/analyzeOutreach", name), "utf8");
  const start = file.indexOf("`");
  const end = file.lastIndexOf("`");
  return file.slice(start + 1, end);
}

const resultSchema = {
  type: "object",
  properties: {
    readable: { type: "boolean" },
    content_type: { type: "string", enum: ["conversation", "profile", "unreadable", "question"] },
    answer: { type: "string" },
    last_sender: { type: "string", enum: ["incoming", "outgoing", "unclear", "none"] },
    adult_status: { type: "string", enum: ["established", "uncertain", "minor_indication"] },
    blocked: { type: "boolean" },
    block_reason: { type: "string" },
    stage: { type: "string" },
    reading: { type: "string" },
    turn_explanation: { type: "string" },
    questions: { type: "array", maxItems: 12, items: { type: "string" } },
    replies: { type: "array", maxItems: 2, items: { type: "object", properties: { angle: { type: "string" }, bubbles: { type: "array", minItems: 1, maxItems: 3, items: { type: "string" } } }, required: ["angle", "bubbles"] } },
    next_step: { type: "string" },
    messages: { type: "array", maxItems: 20, items: { type: "object", properties: { excerpt: { type: "string" }, feedback: { type: "string" }, improved_message: { type: "string" } }, required: ["excerpt", "feedback", "improved_message"] } },
  },
  required: ["readable", "content_type", "answer", "last_sender", "adult_status", "blocked", "block_reason", "stage", "reading", "turn_explanation", "questions", "replies", "next_step", "messages"],
};

export async function analyzeOutreach(user: User, body: Record<string, unknown>) {
  void user;
  const role = String(body.own_role || "");
  const side = String(body.own_side || "");
  const context = String(body.context || "");
  const image = String(body.image_url || "");
  if (!["agency", "model"].includes(role) || !["auto", "left", "right"].includes(side) || context.length > 4000 || (!image && !context.trim()) || (image && !image.startsWith("https://"))) {
    return { status: 400, body: { error: "Ajoutez une image valide ou une question de 4 000 caractères maximum." } };
  }
  const language = body.language === "en" ? "en" : "fr";
  const agencyPrompt = loadPrompt("agencyPrompt.js");
  const modelPrompt = loadPrompt("modelPrompt.js");
  const application = loadPrompt("application.js");
  const consigne = `${role === "model" ? modelPrompt : agencyPrompt}\n\n${application}`;
  const prompt = `${consigne}

Entrée : ${image ? "une image, éventuellement accompagnée de texte" : "du texte uniquement, aucune image jointe"}.
Date de référence UTC : ${new Date().toISOString()}.
Langue obligatoire de TOUS les champs explicatifs (answer, stage, reading, turn_explanation, block_reason, questions, next_step, feedback et angle) : ${language === "en" ? "anglais" : "français"}, sans mélange de langues. Les extraits fidèles et messages prêts à envoyer restent dans la langue et le registre de la prospect.
Question ou contexte fourni : ${JSON.stringify(context.trim())}.
Messages de l'utilisateur : ${side === "auto" ? "détection automatique à partir des indices clairs de l'interface et des échanges. Ne suppose jamais un côté fixe. En cas de doute, demande de choisir droite ou gauche." : "bulles du côté " + (side === "right" ? "droit" : "gauche") + ", choix explicite prioritaire sur toute inférence de rôle."}`;
  const key = process.env.LLM_API_KEY || "";
  if (!key) return { status: 500, body: { error: "L'analyse a échoué. Veuillez réessayer." } };
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const content: unknown[] = [{ type: "text", text: prompt }];
  if (image) content.push({ type: "image_url", image_url: { url: image } });
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: "Réponds uniquement avec un objet JSON conforme au schéma." }, { role: "user", content }],
    }),
  });
  if (!res.ok) return { status: 500, body: { error: "L'analyse a échoué. Veuillez réessayer." } };
  const data = await res.json().catch(() => null) as { choices?: { message?: { content?: string } }[] };
  const raw = data?.choices?.[0]?.message?.content || "";
  let result: Record<string, unknown>;
  try {
    result = JSON.parse(raw.replace(/^```json\s*|```$/g, ""));
  } catch {
    return { status: 500, body: { error: "L'analyse a échoué. Veuillez réessayer." } };
  }
  void resultSchema;
  const noDraft = !result.readable || result.blocked || result.adult_status === "minor_indication";
  const ourTurn = (result.content_type === "conversation" && result.last_sender === "incoming") || (result.content_type === "profile" && result.last_sender === "none");
  if (noDraft || !ourTurn) result.replies = [];
  if (!result.readable) result.messages = [];
  if (noDraft) result.messages = (Array.isArray(result.messages) ? result.messages : []).map((item) => ({ ...(item as object), improved_message: "" }));
  return { status: 200, body: result };
}
