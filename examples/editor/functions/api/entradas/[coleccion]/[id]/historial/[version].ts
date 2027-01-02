import { cms } from "../../../../../_lib/cms.ts";

/** GET /api/entradas/<coleccion>/<id>/historial/<version> · One published version. */
export const onRequestGet = cms.entries.version;
