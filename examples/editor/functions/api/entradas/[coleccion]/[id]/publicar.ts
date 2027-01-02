import { cms } from "../../../../_lib/cms.ts";

/** POST /api/entradas/<coleccion>/<id>/publicar · Validates and publishes the entry. */
export const onRequestPost = cms.entries.publish;
