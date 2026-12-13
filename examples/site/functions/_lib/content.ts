/**
 * The site's read API: the published content of the documents, from the D1 database the editor
 * publishes to. Public and read only; responses are kept in Cloudflare's CDN cache.
 */
import { createPagesPublicApi } from "@majornutcracker/cms-cloudflare";

export const content = createPagesPublicApi({ timeZone: "UTC" });
