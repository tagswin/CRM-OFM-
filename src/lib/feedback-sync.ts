import { prisma } from "./db";
import type { User } from "@prisma/client";

const FEEDBACK_API_URL = "https://retours.keodashboard.com/v1/feedback";

export async function syncFeedback(user: User | null, appHost: string, appId: string) {
  if (!user) return { status: 401 as const, body: { error: "Unauthorized" } };
  const key = process.env.FEEDBACK_API_KEY || "rfk_nqOhxqBlIk_qq0IFk0oDp2FyPfeLnLsZ";
  const source = { app_id: appId || "", app_host: String(appHost || "").slice(0, 253) };
  try {
    let sent = 0;
    for (let round = 0; round < 10; round++) {
      const pending = await prisma.feedback.findMany({
        where: { syncedAt: null },
        orderBy: { createdAt: "asc" },
        take: 50,
      });
      if (!pending.length) break;
      const items = pending.map((item) => ({
        external_id: item.id,
        type: item.type,
        message: item.message,
        page_path: item.pagePath,
        team_id: item.teamId,
        created_by: item.createdBy,
        created_at: item.createdAt.toISOString(),
      }));
      const res = await fetch(FEEDBACK_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Feedback-Key": key },
        body: JSON.stringify({ source, items }),
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (!res || !res.ok) break;
      const now = new Date();
      await prisma.feedback.updateMany({
        where: { id: { in: pending.map((item) => item.id) } },
        data: { syncedAt: now },
      });
      sent += pending.length;
      if (pending.length < 50) break;
    }
    return { status: 200 as const, body: { sent } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: 500 as const, body: { error: message } };
  }
}
