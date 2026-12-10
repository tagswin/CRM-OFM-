import { listRecruitmentAccounts } from "@/lib/crm";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  return NextResponse.json({ items: await listRecruitmentAccounts(user) });
}
