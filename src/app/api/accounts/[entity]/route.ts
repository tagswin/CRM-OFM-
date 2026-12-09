import { NextResponse } from "next/server";
import { createEntity, listEntity } from "@/lib/accounts-server";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";

type Ctx = { params: Promise<{ entity: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const { entity } = await ctx.params;
  const items = await listEntity(user, entity);
  if (!items) return jsonError(404, "Élément introuvable");
  return NextResponse.json({ items });
}

export async function POST(req: Request, ctx: Ctx) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const { entity } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const result = await createEntity(user, entity, body);
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    return jsonError(500, error instanceof Error ? error.message : "Une erreur est survenue, réessayez");
  }
}
