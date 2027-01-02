import { content } from "../../../_lib/content.ts";

/** GET /api/entradas/<coleccion>?pagina=<n> · The published entries, newest first. */
export const onRequestGet = content.entries.list;
