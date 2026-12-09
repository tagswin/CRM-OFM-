import { listNotes } from "@/lib/crm";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const leadId = new URL(request.url).searchParams.get("lead_id") || "";
  const items = await listNotes(user, leadId);
  if (!items) return jsonError(404, "Lead introuvable dans ce compte.");
  return NextResponse.json({ items });
}
