/** Names of the documents' fields in the editor (`labels.fields` of the site's configuration). */
import { config } from "./config.ts";

export const fieldLabel = (key: string) =>
  config().labels.fields[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
