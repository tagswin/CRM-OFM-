import { createFeedback } from "@/lib/feedback";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await req.json().catch(() => ({}));
  const result = await createFeedback(user, body);
  if (result.status !== 200) return jsonError(result.status, String((result.body as { error?: string }).error || "La demande est invalide"));
  return NextResponse.json(result.body);
}
