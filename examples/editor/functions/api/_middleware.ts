import { cms } from "../_lib/cms.ts";

/**
 * Every route of the editor's API needs a user verified by Cloudflare Access (locally, DEV_EMAIL) and,
 * to write, a request that comes from the editor itself.
 */
export const onRequest = cms.middleware;
