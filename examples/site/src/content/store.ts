/**
 * The site's content: the build copy first, then what is published (GET /api/contenido/versiones)
 * downloaded in the background. In the editor's canvas, `pinDocuments` paints the editor's drafts.
 */
import { createContentStore } from "@majornutcracker/cms/site";
import { INITIAL, migrate, SCHEMA_VERSION } from "./documents.ts";
import type { General, Layout, Page, Seo } from "./schema.ts";

/** Minimum shape of a document; the full validation (zod) runs when publishing. */
function isValid(id: string, doc: unknown): boolean {
  if (!doc || typeof doc !== "object") return false;
  const d = doc as { esquema?: unknown; secciones?: unknown };
  if (d.esquema !== SCHEMA_VERSION) return false;
  return (
    ["general", "layout", "seo"].includes(id) || Array.isArray(d.secciones)
  );
}

const store = createContentStore({
  copy: INITIAL,
  versions: {},
  migrate,
  isValid,
  storageKey: "example-site:content",
});

export const page = (id: string) => store.get<Page>(id);
export const layout = () => store.get<Layout>("layout");
export const general = () => store.get<General>("general");
export const seo = () => store.get<Seo>("seo");

/** Paints the component again when the content changes. */
export const useContent = store.useContent;

/** Checks the published versions and downloads what changed. It never throws. */
export const updateContent = store.update;

/** A downloaded document broke a page: go back to the build copy. */
export const discardDownloaded = store.discardDownloaded;

/** The editor's canvas: paint with these documents instead of the published ones. */
export const pinDocuments = store.pinDocuments;
