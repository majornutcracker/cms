/**
 * The site's read API: the published documents and entries of the collections, from the D1 database the editor
 * publishes to. Public and read only; responses are kept in Cloudflare's CDN cache.
 */
import { createPagesPublicApi } from "@majornutcracker/cms-cloudflare";
import { COLLECTIONS } from "../../src/content/collections.ts";

export const content = createPagesPublicApi({
  timeZone: "UTC",
  collections: COLLECTIONS,
});
