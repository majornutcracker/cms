/**
 * The site's collections: many entries with the same fields, each one with its own page. This café has
 * one, its news; another site could have a blog, events, or none. The editor's API and the site's both
 * import them from here.
 */
import { z } from "zod";
import { collection, line, type EntryOf } from "@majornutcracker/cms/schema";

/** What a piece of news is about. */
export const NEWS_CATEGORIES = ["novedades", "eventos"] as const;

/** `/noticias/<direccion>`. Every entry has a title, a summary, a date, a cover and a body; the rest is the café's. */
export const news = collection({
  id: "noticias",
  route: "/noticias",
  names: { plural: "Noticias", singular: "noticia" },
  fields: {
    categoria: z.enum(NEWS_CATEGORIES),
    autor: line(60).optional(),
  },
  // What a list gets besides the title, the summary, the date and the cover
  card: ["categoria"],
});
export type News = EntryOf<typeof news>;

export const COLLECTIONS = [news];
