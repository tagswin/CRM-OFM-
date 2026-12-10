import { NextResponse } from "next/server";
import { syncFeedback } from "@/lib/feedback-sync";
import { userFromRequest } from "@/lib/session";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  const body = await req.json().catch(() => ({}));
  const appId = req.headers.get("Base44-App-Id") || process.env.APP_ID || "";
  const result = await syncFeedback(user, String(body.app_host || ""), appId);
  return NextResponse.json(result.body, { status: result.status });
}
