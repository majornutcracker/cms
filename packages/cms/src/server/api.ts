/**
 * The editor's API: `guard` for every request (who it is and, to write, that it comes from the editor)
 * and one handler per route. Each platform mounts them on its own routing (see
 * `@majornutcracker/cms-cloudflare`).
 */
import type { CmsConfig } from "./config.ts";
import type { Handler } from "./context.ts";
import { documentHandlers } from "./documents.ts";
import { entryHandlers } from "./entries.ts";
import { json } from "./http.ts";
import { rejectCrossOrigin } from "./origin.ts";
import type { Identity } from "./ports.ts";
import { promotionHandlers } from "./promotion.ts";

/**
 * Every request to the editor's API needs a verified user and, to write, to come from the editor
 * itself. Returns the user's email, or the rejection response.
 */
export async function guard(
  request: Request,
  identity: Identity,
): Promise<string | Response> {
  const user = await identity.whoIs(request);
  if (!user) return json(401, { error: "unauthorized" });
  return rejectCrossOrigin(request) ?? user;
}

/** GET /api/yo · Who is in the editor. */
const me: Handler = async (_request, { user }) => json(200, { correo: user });

export function createCmsApi(config: CmsConfig) {
  return {
    guard,
    me,
    documents: documentHandlers(config),
    promotion: promotionHandlers(config),
    entries: entryHandlers(config),
  };
}

export type CmsApi = ReturnType<typeof createCmsApi>;
