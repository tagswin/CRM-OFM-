import { createHash } from "crypto";

const API = "https://api.apify.com/v2";

export function apifyToken() {
  const token = process.env.APIFY_TOKEN || "";
  if (!token) throw new Error("APIFY_TOKEN manquant");
  return token;
}

export function webhookSecret(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function appUrlFromRequest(req: Request) {
  const origin = new URL(req.url).origin;
  if (!/^https:\/\//.test(origin) || /localhost|127\.0\.0\.1/.test(origin)) return "";
  return origin;
}

export async function startRun(actorId: string, input: unknown, opts: { appUrl?: string } = {}) {
  const token = apifyToken();
  const appUrl = opts.appUrl || "";
  let url = `${API}/acts/${actorId}/runs?token=${token}&timeout=3600&memory=1024`;
  if (/^https:\/\//.test(appUrl)) {
    const webhookKey = webhookSecret(token);
    url += "&webhooks=" + encodeURIComponent(Buffer.from(JSON.stringify([{
      eventTypes: ["ACTOR.RUN.SUCCEEDED", "ACTOR.RUN.FAILED", "ACTOR.RUN.TIMED_OUT", "ACTOR.RUN.ABORTED"],
      requestUrl: `${appUrl}/functions/apifyCampaignWebhook`,
      payloadTemplate: '{"runId": {{resource.id}}}',
      headersTemplate: JSON.stringify({ "x-apify-webhook-secret": webhookKey }),
    }])).toString("base64"));
  }
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  const data = await res.json().catch(() => ({})) as { data?: { id?: string; defaultDatasetId?: string }; error?: { message?: string } };
  if (!res.ok || !data.data?.id) throw new Error(data.error?.message || "Run Apify statut");
  return { runId: data.data.id, datasetId: data.data.defaultDatasetId || "" };
}

export async function getRun(runId: string) {
  const token = apifyToken();
  const res = await fetch(`${API}/actor-runs/${runId}?token=${token}`);
  const data = await res.json().catch(() => ({})) as { data?: { status?: string; statusMessage?: string; defaultDatasetId?: string } };
  return data.data || { status: "FAILED", statusMessage: "", defaultDatasetId: "" };
}

export async function getDatasetItems(datasetId: string, limit = 2000) {
  const token = apifyToken();
  const res = await fetch(`${API}/datasets/${datasetId}/items?token=${token}&clean=true&limit=${limit}`);
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data as Record<string, unknown>[] : [];
}

export const ACTORS = {
  following: "publicsignallabs~instagram-following",
  profiles: "apify~instagram-profile-scraper",
  posts: "apify~instagram-scraper",
};
