/** Names and kinds of the documents, for the panel. */
import { config } from "./config.ts";

const DOCUMENTS = () => config().documents;

export const documentName = (id: string) =>
  DOCUMENTS().find((d) => d.id === id)?.name ?? id;

const kind = (id: string) => DOCUMENTS().find((d) => d.id === id)?.kind;

/** Header, footer and shared info: they show on every page */
export const isGlobal = (id: string) =>
  kind(id) === "layout" || kind(id) === "general";

/** Pages edited in the canvas (not the 404 among button destinations: see Settings) */
export const PAGES = () =>
  DOCUMENTS()
    .filter((d) => d.kind === "pagina" || d.kind === "legal")
    .map((d) => ({ id: d.id, name: d.name, route: d.route }));

/**
 * The panel's own pages to edit the header and the footer of each brand: they look as on the site,
 * with a filler in place of the content.
 */
export const FRAMES = () =>
  config().frames.map((m) => ({
    id: m.id,
    name: m.name,
    route: m.route,
    brand: m.brand,
  }));

/** Is the route one of those panel pages? */
export const isFrame = (route: string) => route.startsWith("/_marco/");

/** What can be chosen in the bar's selector: first the header and footer, then the pages. */
export const SELECTABLE = (): {
  id: string;
  name: string;
  route: string;
}[] => [...FRAMES(), ...PAGES()];

/** Where a document is edited: its page, or the header-and-footer one. */
export const routeOf = (id: string) =>
  SELECTABLE().find((p) => p.id === id)?.route;
