import { cms } from "../../../_lib/cms.ts";

/** GET /api/entradas/<coleccion> · Every entry of a collection, without its content. */
export const onRequestGet = cms.entries.list;

/** POST /api/entradas/<coleccion> · A new entry, as a draft. */
export const onRequestPost = cms.entries.create;
