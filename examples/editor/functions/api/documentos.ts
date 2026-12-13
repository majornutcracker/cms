import { cms } from "../_lib/cms.ts";

/** GET /api/documentos · The documents with their published version (creates the cms_ tables). */
export const onRequestGet = cms.documents.list;
