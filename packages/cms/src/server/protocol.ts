/**
 * What the editor, the site and the API agree on: stamps, limits and response shapes. The JSON keys
 * (`versiones`, `sellos`…) are the API's contract and stay as they are.
 */

/** Versions kept per document; publishing deletes the oldest ones. */
export const HISTORY_MAX = 100;

/** Promotion log entries kept; adding one deletes the oldest ones. */
export const LOG_MAX = 500;

/** Valid document ids: lowercase letters, digits and hyphens. */
export const DOCUMENT_ID = /^[a-z0-9-]{1,60}$/;

/**
 * For this long after a publication, the previous version is still public: whoever asked for the
 * versions right before it still gets the previous one. More than the 30 s the CDN keeps the versions.
 */
export const PREVIOUS_VERSION_GRACE_MS = 2 * 60 * 1000;

/**
 * Stamp of a document in the editor: the published version editing started from. The editor sends it
 * when publishing (X-Sello header); if it no longer matches, someone else published first and the API
 * answers 409 instead of overwriting that change.
 */
export const documentStamp = (version: number | null) => String(version ?? 0);

/**
 * Stamp of the promotion: when it was published and when the draft was saved, as the editor knows
 * them. The API answers 409 if the side about to be replaced changed.
 */
export const promotionStamp = (e: {
  publicada: string | null;
  edicion: string | null;
}) => `${e.publicada ?? 0}|${e.edicion ?? 0}`;

/** Response of GET /api/contenido/versiones */
export type PublishedVersions = {
  esquema: number;
  versiones: Record<string, number>;
  /**
   * Stamp of each version (its publication date). If a store is reset, version numbers start over: the
   * stamp tells one «version 1» from another.
   */
  sellos: Record<string, string>;
};

/** Actions written to the promotion log when it is removed from the site (stored data). */
export const LOG_REMOVE = "quitar";
export const LOG_REMOVE_TO_DRAFT = "quitar (a Edición)";
