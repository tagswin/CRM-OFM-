import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { acceptTeamInvite, createTeamInvite, listTeamMembers, updateTeamMember } from "@/lib/team";

type Ctx = { params: Promise<{ name: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { name } = await ctx.params;
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    if (name === "listTeamMembers") {
      const result = await listTeamMembers(user);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "createTeamInvite") {
      const result = await createTeamInvite(user, requestOrigin(req));
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "acceptTeamInvite") {
      const result = await acceptTeamInvite(user, body.token);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "updateTeamMember") {
      const result = await updateTeamMember(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    return NextResponse.json({ error: "Élément introuvable" }, { status: 404 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Une erreur est survenue, réessayez";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
