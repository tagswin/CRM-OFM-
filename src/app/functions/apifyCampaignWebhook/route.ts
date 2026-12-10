import { handleWebhook } from "@/lib/campaign-api";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  try {
    const result = await handleWebhook(req, body);
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Une erreur est survenue, réessayez";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
