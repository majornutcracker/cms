import { cms } from "../../../_lib/cms.ts";

/** GET /api/documentos/<id> · The published document (if any) and the initial content. */
export const onRequestGet = cms.documents.get;
