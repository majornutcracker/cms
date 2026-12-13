/** Names of the documents' fields in the editor (`labels.fields` of the site's configuration). */
import { config } from "./config.ts";

export const fieldLabel = (clave: string) =>
  config().labels.fields[clave] ??
  clave.charAt(0).toUpperCase() + clave.slice(1);
