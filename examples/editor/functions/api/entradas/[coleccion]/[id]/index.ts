import { cms } from "../../../../_lib/cms.ts";

/** GET /api/entradas/<coleccion>/<id> · The entry to edit it: its draft and what is published. */
export const onRequestGet = cms.entries.get;

/** PUT /api/entradas/<coleccion>/<id> · Saves the draft. */
export const onRequestPut = cms.entries.save;

/** DELETE /api/entradas/<coleccion>/<id> · Deletes an entry that is not on the site. */
export const onRequestDelete = cms.entries.remove;
