import { content } from "../../../_lib/content.ts";

/** GET /api/contenido/<id>/<version> · One published version of a document (immutable). */
export const onRequestGet = content.document;
