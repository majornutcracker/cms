import { content } from "../../../_lib/content.ts";

/** GET /api/entradas/<coleccion>/<direccion> · One published entry. */
export const onRequestGet = content.entries.entry;
