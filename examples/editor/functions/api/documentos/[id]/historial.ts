import { cms } from "../../../_lib/cms.ts";

/** GET /api/documentos/<id>/historial · The published versions, newest first. */
export const onRequestGet = cms.documents.history;
