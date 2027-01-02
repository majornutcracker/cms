import { cms } from "../../../../_lib/cms.ts";

/** GET /api/entradas/<coleccion>/<id>/historial · Its published versions. */
export const onRequestGet = cms.entries.history;
