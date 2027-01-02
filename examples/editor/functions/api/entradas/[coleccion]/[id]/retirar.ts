import { cms } from "../../../../_lib/cms.ts";

/** POST /api/entradas/<coleccion>/<id>/retirar · Takes the entry off the site. */
export const onRequestPost = cms.entries.withdraw;
