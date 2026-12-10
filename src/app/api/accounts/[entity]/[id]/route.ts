import { NextResponse } from "next/server";
import { deleteEntity, updateEntity } from "@/lib/accounts-server";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";

type Ctx = { params: Promise<{ entity: string; id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const { entity, id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const result = await updateEntity(user, entity, id, body);
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    return jsonError(500, error instanceof Error ? error.message : "Une erreur est survenue, réessayez");
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const { entity, id } = await ctx.params;
  try {
    const result = await deleteEntity(user, entity, id);
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    return jsonError(500, error instanceof Error ? error.message : "Une erreur est survenue, réessayez");
  }
}
