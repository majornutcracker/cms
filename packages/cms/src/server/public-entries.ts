/**
 * What the site reads of its collections: the published entries, by pages and without their body, and one
 * entry by its address. Who wrote or published them never leaves the editor.
 */
import { ADDRESS, MAX_ADDRESS } from "../schema/collection.ts";
import type { Collection } from "../schema/collection-schema.ts";
import type { PublicConfig } from "./config.ts";
import type { PublicHandler } from "./context.ts";
import { json, NO_STORE } from "./http.ts";
import type { PublishedEntry } from "./ports.ts";
import type { EntriesPage, PublicEntry } from "./protocol.ts";

/** The CDN keeps them 30 s, like the versions of the documents: a change takes at most that to show. */
const CACHE_ENTRIES = "public, max-age=0, s-maxage=30";

export function publicEntryHandlers(config: PublicConfig) {
  const collections = new Map(config.collections?.map((c) => [c.id, c]));

  /** The content in the collection's current structure. */
  const contentOf = (c: Collection, e: PublishedEntry) =>
    c.migrate(c.id, JSON.parse(e.content)) as Record<string, unknown>;

  /**
   * GET /api/entradas/<coleccion>?pagina=<n> · The published entries, newest first: only the fields a card
   * shows. Without a store or with nothing published, an empty page.
   */
  const list: PublicHandler = async (request, { store, params }) => {
    const c = collections.get(params.coleccion);
    if (!c) return json(404, { error: "not_found" });
    const page = Number(new URL(request.url).searchParams.get("pagina") ?? 1);
    if (!Number.isInteger(page) || page < 1)
      return json(400, { error: "pagina" });
    const none: EntriesPage = {
      entradas: [],
      pagina: page,
      paginas: 0,
      total: 0,
    };
    if (!store) return json(200, none, NO_STORE);
    try {
      const { total, entries } = await store.entries.published(c.id, {
        limit: c.pageSize,
        offset: (page - 1) * c.pageSize,
      });
      const body: EntriesPage = {
        entradas: entries.map((e) => {
          const content = contentOf(c, e);
          const card = Object.fromEntries(
            c.card.flatMap((f) =>
              content[f] === undefined ? [] : [[f, content[f]]],
            ),
          );
          return { ...card, id: e.id } as EntriesPage["entradas"][number];
        }),
        pagina: page,
        paginas: Math.ceil(total / c.pageSize),
        total,
      };
      return json(200, body, CACHE_ENTRIES);
    } catch (e) {
      console.error(`entries of ${c.id}: store`, e);
      return json(503, { error: "unavailable" });
    }
  };

  /**
   * GET /api/entradas/<coleccion>/<direccion> · One published entry. Asked by an address it had before, it
   * comes with the current one in `direccion`: the site redirects to it.
   */
  const entry: PublicHandler = async (_request, { store, params }) => {
    const c = collections.get(params.coleccion);
    const address = params.direccion;
    if (!c || address.length > MAX_ADDRESS || !ADDRESS.test(address))
      return json(404, { error: "not_found" });
    if (!store) return json(503, { error: "unavailable" });
    try {
      const e = await store.entries.publishedAt(c.id, address);
      if (!e) return json(404, { error: "not_found" });
      const body = {
        ...contentOf(c, e),
        id: e.id,
        version: e.version,
        publicadoEn: e.at,
      } as PublicEntry;
      return json(200, body, CACHE_ENTRIES);
    } catch (e) {
      console.error(`entry ${c.id}/${address}: store`, e);
      return json(503, { error: "unavailable" });
    }
  };

  return { list, entry };
}
