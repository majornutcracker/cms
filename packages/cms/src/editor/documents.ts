/** Names and kinds of the documents, for the panel. */
import { config } from "./config.ts";

const DOCUMENTOS = () => config().documents;

export const documentName = (id: string) =>
  DOCUMENTOS().find((d) => d.id === id)?.name ?? id;

const clase = (id: string) => DOCUMENTOS().find((d) => d.id === id)?.kind;

/** Header, footer and shared info: they show on every page */
export const isGlobal = (id: string) =>
  clase(id) === "layout" || clase(id) === "general";

/** Pages edited in the canvas (not the 404 among button destinations: see Settings) */
export const PAGES = () =>
  DOCUMENTOS()
    .filter((d) => d.kind === "pagina" || d.kind === "legal")
    .map((d) => ({ id: d.id, nombre: d.name, ruta: d.route }));

/**
 * The panel's own pages to edit the header and the footer of each brand: they look as on the site,
 * with a filler in place of the content.
 */
export const FRAMES = () =>
  config().frames.map((m) => ({
    id: m.id,
    nombre: m.name,
    ruta: m.route,
    marca: m.brand,
  }));

/** Is the route one of those panel pages? */
export const isFrame = (ruta: string) => ruta.startsWith("/_marco/");

/** What can be chosen in the bar's selector: first the header and footer, then the pages. */
export const SELECTABLE = (): {
  id: string;
  nombre: string;
  ruta: string;
}[] => [...FRAMES(), ...PAGES()];

/** Where a document is edited: its page, or the header-and-footer one. */
export const routeOf = (id: string) =>
  SELECTABLE().find((p) => p.id === id)?.ruta;
