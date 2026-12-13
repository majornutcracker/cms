import { cms } from "../../../_lib/cms.ts";

/** POST /api/documentos/<id>/restaurar · Publishes an older version again, as a new one. */
export const onRequestPost = cms.documents.restore;
