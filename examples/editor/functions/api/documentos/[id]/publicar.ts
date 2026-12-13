import { cms } from "../../../_lib/cms.ts";

/**
 * POST /api/documentos/<id>/publicar · Publishes the draft the editor sends as a new version, if it
 * matches its schema. X-Sello: the version editing started from (409 if someone published first).
 */
export const onRequestPost = cms.documents.publish;
