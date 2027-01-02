import { cms } from "../../../../_lib/cms.ts";

/** DELETE /api/entradas/<coleccion>/<id>/borrador · Drops the changes that were not published. */
export const onRequestDelete = cms.entries.discard;
