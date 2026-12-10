import { NextResponse } from "next/server";
import { ensureDefault } from "@/lib/accounts-server";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  try {
    const result = await ensureDefault(user);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(500, error instanceof Error ? error.message : "Une erreur est survenue, réessayez");
  }
}
