/**
 * What the site reads: the published version of each document, a document by version, the current
 * promotion and its images. Read only, no login. Each response says how long a CDN may keep it
 * (Cache-Control); keeping it is the adapter's job.
 */
import {
  currentElements,
  imageIds,
  fromBase64,
  IMAGE_ID,
  IMAGE_TYPES,
  isCurrent,
  normalizePromotion,
  type PublicPromotion,
} from "../schema/promotion.ts";
import type { PublicConfig } from "./config.ts";
import type { PublicHandler } from "./context.ts";
import { json, NO_STORE } from "./http.ts";
import {
  DOCUMENT_ID,
  PREVIOUS_VERSION_GRACE_MS,
  type PublishedVersions,
} from "./protocol.ts";
import { publicEntryHandlers } from "./public-entries.ts";

/** Versions: the browser does not keep them; the CDN, 30 s (a change takes at most that to show). */
export const CACHE_VERSIONS = "public, max-age=0, s-maxage=30";
/**
 * A document by version never changes: the browser keeps it forever. The CDN only 5 minutes, so that a
 * replaced version (for example, with data published by mistake) stops being served.
 */
export const CACHE_DOCUMENT =
  "public, max-age=31536000, s-maxage=300, immutable";
/**
 * An image never changes: the browser keeps it forever. The CDN only 5 minutes, so that an image taken
 * off the site stops being served.
 */
export const CACHE_IMMUTABLE =
  "public, max-age=31536000, s-maxage=300, immutable";

const NONE: PublishedVersions = { esquema: 0, versiones: {}, sellos: {} };
const NO_PROMOTION = { promocion: null };

export function createPublicApi(config: PublicConfig) {
  /**
   * GET /api/contenido/versiones · Published version of each document: { esquema, versiones: { id: n } }.
   * The site asks on every visit and downloads only the documents that changed. Without a store or with
   * nothing published, the versions are empty and the site uses the copy from its build.
   */
  const versions: PublicHandler = async (_request, { store }) => {
    if (!store) return json(200, NONE, NO_STORE);
    try {
      const rows = await store.documents.publishedVersions();
      const body: PublishedVersions = {
        esquema: Math.max(0, ...rows.map((r) => r.schemaVersion)),
        versiones: Object.fromEntries(rows.map((r) => [r.id, r.version])),
        sellos: Object.fromEntries(rows.map((r) => [r.id, r.at])),
      };
      return json(200, body, CACHE_VERSIONS);
    } catch (e) {
      console.error("content versions: store", e);
      return json(200, NONE, NO_STORE);
    }
  };

  /**
   * GET /api/contenido/<id>/<version> · The published version of a document (or the previous one, for
   * PREVIOUS_VERSION_GRACE_MS after a publication). The rest of the history is not public. Since the
   * version is in the URL, the response never changes: the browser keeps it forever.
   */
  const document: PublicHandler = async (_request, { store, params }) => {
    const id = params.id;
    const version = Number(params.version);
    if (!DOCUMENT_ID.test(id) || !Number.isInteger(version) || version < 1)
      return json(404, { error: "not_found" });
    if (!store) return json(503, { error: "unavailable" });
    try {
      const content = await store.documents.publicVersion(
        id,
        version,
        new Date(Date.now() - PREVIOUS_VERSION_GRACE_MS).toISOString(),
      );
      if (content === null) return json(404, { error: "not_found" });
      return new Response(content, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": CACHE_DOCUMENT,
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (e) {
      console.error(`content ${id}/${version}: store`, e);
      return json(503, { error: "unavailable" });
    }
  };

  /**
   * GET /api/promocion · The current promotion (popup), or { promocion: null }. Only the data: each
   * image is asked for separately, by its id. The CDN keeps it 30 s, like the content versions.
   */
  const promotion: PublicHandler = async (_request, { store }) => {
    if (!store) return json(200, NO_PROMOTION, NO_STORE);
    try {
      const row = await store.promotion.readPublished();
      if (!row) return json(200, NO_PROMOTION, CACHE_VERSIONS);
      // What was saved before written notices (images only) is brought to the current shape
      const p = normalizePromotion(JSON.parse(row.content));
      // Off, or with all its elements past their last day: the site gets nothing (the browser checks too)
      if (!isCurrent(p, config.timeZone))
        return json(200, NO_PROMOTION, CACHE_VERSIONS);
      const body: PublicPromotion = {
        ...p,
        elementos: currentElements(p, config.timeZone),
        sello: row.stamp,
      };
      return json(200, { promocion: body }, CACHE_VERSIONS);
    } catch (e) {
      console.error("promotion: store", e);
      return json(200, NO_PROMOTION, NO_STORE);
    }
  };

  /**
   * GET /api/promocion/imagen/<id> · One image of the promotion, in binary (the store may keep it in base64). The id
   * is random and never changes image: browsers and the CDN keep it forever.
   */
  const image: PublicHandler = async (_request, { store, params }) => {
    const id = params.id;
    if (!IMAGE_ID.test(id)) return json(404, { error: "not_found" });
    if (!store) return json(503, { error: "unavailable" });
    try {
      // Only the images of the published promotion: those being prepared in the editor are not public
      const published = await store.promotion.readPublished();
      if (
        !published ||
        !imageIds(normalizePromotion(JSON.parse(published.content))).includes(
          id,
        )
      )
        return json(404, { error: "not_found" });
      const row = await store.images.get(id);
      if (!row || !(IMAGE_TYPES as readonly string[]).includes(row.type))
        return json(404, { error: "not_found" });
      const bytes =
        typeof row.data === "string" ? fromBase64(row.data) : row.data;
      return new Response(bytes, {
        headers: {
          "Content-Type": row.type,
          "Cache-Control": CACHE_IMMUTABLE,
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (e) {
      console.error(`promotion image ${id}: store`, e);
      return json(503, { error: "unavailable" });
    }
  };

  return {
    versions,
    document,
    promotion,
    image,
    entries: publicEntryHandlers(config),
  };
}
