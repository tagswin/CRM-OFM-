import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { authenticateApiKey } from "@/lib/api-keys";
import { registerRosterTools } from "@/lib/mcp-tools";

export const runtime = "nodejs";
export const maxDuration = 60;

const handler = createMcpHandler(
  (server) => {
    registerRosterTools(server);
  },
  { serverInfo: { name: "roster", version: "1.0.0" } },
  {
    basePath: "/api",
    maxDuration: 60,
    disableSse: true,
    verboseLogs: false,
    sessionIdGenerator: undefined,
  },
);

const authenticated = withMcpAuth(
  handler,
  async (_req, bearer) => {
    if (!bearer) return undefined;
    const auth = await authenticateApiKey(bearer);
    if (!auth) return undefined;
    const info: AuthInfo = {
      token: auth.keyHash,
      clientId: auth.user.id,
      scopes: ["roster"],
      extra: { userId: auth.user.id },
    };
    return info;
  },
  { required: true },
);

async function entry(req: Request) {
  if (!req.headers.get("authorization")) {
    const headerKey = req.headers.get("x-api-key");
    if (headerKey) {
      const headers = new Headers(req.headers);
      headers.set("authorization", `Bearer ${headerKey.trim()}`);
      req = new Request(req, { headers });
    }
  }
  return authenticated(req);
}

export { entry as GET, entry as POST, entry as DELETE };
