import { content } from "../../_lib/content.ts";

/**
 * GET /api/contenido/versiones · The published version of each document. The site asks on every visit
 * and downloads only the documents that changed.
 */
export const onRequestGet = content.versions;
