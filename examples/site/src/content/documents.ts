/**
 * The site's content documents and their build copy. No zod and no React here: the site, the editor
 * and the editor's Pages Functions all import this module.
 */
import { createMigration } from "@majornutcracker/cms/schema";
import about from "./documents/about.json";
import general from "./documents/general.json";
import home from "./documents/home.json";
import layout from "./documents/layout.json";
import seo from "./documents/seo.json";

/**
 * Version of the documents' structure (the `esquema` field of each one). Raise it, and add a step to
 * `migrate`, when a change to the schemas would break what is already published.
 */
export const SCHEMA_VERSION = 1;

/** Brings a document published with an older structure to `SCHEMA_VERSION`. No steps yet. */
export const migrate = createMigration({ version: SCHEMA_VERSION, steps: {} });

/** Every document: its id, its name in the editor, its kind and the page where it is seen. */
export const DOCUMENTS = [
  {
    id: "general",
    name: "Información compartida",
    kind: "general",
    route: "/",
  },
  {
    id: "layout",
    name: "Encabezado y pie de página",
    kind: "layout",
    route: "/",
  },
  { id: "home", name: "Inicio", kind: "pagina", route: "/" },
  { id: "about", name: "Nosotros", kind: "pagina", route: "/nosotros" },
  { id: "seo", name: "SEO", kind: "seo", route: "/" },
] as const;

export type DocumentId = (typeof DOCUMENTS)[number]["id"];

/**
 * The build copy: what the site shows until a document is published, and the first draft in the
 * editor. Version 0 for all of them: a real site can fetch what is published at build time and pass
 * its versions to the content store, so that visitors do not download it again.
 */
export const INITIAL: Record<DocumentId, unknown> = {
  general,
  layout,
  home,
  about,
  seo,
};
