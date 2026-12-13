import { cms } from "../../../../_lib/cms.ts";

/** GET /api/documentos/<id>/historial/<version> · One version of the history. */
export const onRequestGet = cms.documents.version;
