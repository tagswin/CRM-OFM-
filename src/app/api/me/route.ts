import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { updateProfile } from "@/lib/user";
import { NextResponse } from "next/server";

export async function PATCH(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await req.json().catch(() => ({}));
  const profile = await updateProfile(user, body);
  return NextResponse.json({ user: profile });
}
