/**
 * Entries of the collections in the editor. Unlike the documents, they are created and deleted, and their
 * draft is kept by the server: an entry is written over several days, from any computer.
 *
 * Every change needs the stamp of the entry as the editor knows it (X-Sello), and the store checks it in
 * the same write: two people never overwrite each other.
 */
import { ENTRY_ID } from "../schema/collection.ts";
import type { Collection } from "../schema/collection-schema.ts";
import type { CmsConfig } from "./config.ts";
import type { Handler, HandlerContext } from "./context.ts";
import { MAX_BYTES, readErrors } from "./documents.ts";
import { json } from "./http.ts";
import { SPANISH_SERVER_MESSAGES } from "./messages.ts";
import type { EntryRow, EntryStore, EntrySummary } from "./ports.ts";
import { HISTORY_MAX } from "./protocol.ts";

/** An entry was never published, is on the site, or was and is not any more. */
const stateOf = (e: EntryRow) =>
  e.published ? "publicada" : e.version ? "retirada" : "borrador";

/** What the editor needs to know about an entry, besides its content. */
const describe = (e: EntryRow) => ({
  id: e.id,
  estado: stateOf(e),
  /** Published, with changes that are not */
  cambios: !!e.published && !!e.draft,
  version: e.version,
  sello: String(e.revision),
  /** Its address on the site now */
  direccion: e.address,
  publicadoEn: e.published?.at ?? null,
  publicadoPor: e.published?.by ?? null,
  guardadoEn: e.draft?.at ?? null,
  guardadoPor: e.draft?.by ?? null,
  creadoEn: e.createdAt,
});

/** What the editor's list shows of each entry. */
const summarize = ({ title, date, ...e }: EntrySummary) => ({
  ...describe(e),
  titulo: title ?? "",
  fecha: date ?? "",
});

/** The body as a JSON object, or the response that rejects it. */
async function readEntry(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return json(413, { error: "too_large" });
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return json(400, { error: "json" });
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    return json(400, { error: "json" });
  return value as Record<string, unknown>;
}

type Found = {
  collection: Collection;
  entries: EntryStore;
  entry: EntryRow;
  context: HandlerContext;
  request: Request;
};

export function entryHandlers(config: CmsConfig) {
  const collections = new Map(config.collections?.map((c) => [c.id, c]));
  const messages = { ...SPANISH_SERVER_MESSAGES, ...config.messages };

  /** A handler of a collection (`params.coleccion`): 404 if the site has no such collection. */
  const inCollection =
    (
      f: (
        collection: Collection,
        entries: EntryStore,
        request: Request,
        context: HandlerContext,
      ) => Promise<Response>,
    ): Handler =>
    async (request, context) => {
      const collection = collections.get(context.params.coleccion);
      if (!collection) return json(404, { error: "not_found" });
      if (!context.store) return json(500, { error: "config" });
      return f(collection, context.store.entries, request, context);
    };

  /** A handler of an entry (`params.id`), already read. */
  const onEntry = (f: (found: Found) => Promise<Response>) =>
    inCollection(async (collection, entries, request, context) => {
      const { id } = context.params;
      const entry = ENTRY_ID.test(id)
        ? await entries.get(collection.id, id)
        : null;
      if (!entry) return json(404, { error: "not_found" });
      return f({ collection, entries, entry, request, context });
    });

  const conflict = (e: EntryRow) =>
    json(409, {
      error: "conflicto",
      sello: String(e.revision),
      por: e.draft?.by ?? e.published?.by ?? null,
      en: e.draft?.at ?? e.published?.at ?? null,
    });

  /**
   * A handler that changes an entry: it needs the stamp the editor knows (428 without it, 409 if it is
   * another one). The change returns the entry as it is left, or null if someone changed it first.
   */
  const changing = (f: (found: Found) => Promise<EntryRow | Response | null>) =>
    onEntry(async (found) => {
      const expected = found.request.headers.get("X-Sello");
      if (expected === null) return json(428, { error: "sello" });
      if (expected !== String(found.entry.revision))
        return conflict(found.entry);
      const result = await f(found);
      if (result instanceof Response) return result;
      if (result) return json(200, describe(result));
      // Changed (or deleted) between reading it and writing it
      const now = await found.entries.get(found.collection.id, found.entry.id);
      return now ? conflict(now) : json(404, { error: "not_found" });
    });

  const rebuild = ({ deployer, background }: HandlerContext) => {
    if (deployer) background(deployer.deploy());
  };

  /** GET /api/entradas/<coleccion> · Every entry, the last one changed first, without its content. */
  const list = inCollection(async (collection, entries) =>
    json(200, (await entries.list(collection.id)).map(summarize)),
  );

  /** POST /api/entradas/<coleccion> · A new entry, as a draft. It can be incomplete. */
  const create = inCollection(
    async (collection, entries, request, { user }) => {
      const content = await readEntry(request);
      if (content instanceof Response) return content;
      const entry = await entries.create({
        id: crypto.randomUUID().replaceAll("-", ""),
        collection: collection.id,
        draft: JSON.stringify(content),
        at: new Date().toISOString(),
        by: user,
      });
      return json(201, describe(entry));
    },
  );

  /**
   * GET /api/entradas/<coleccion>/<id> · The entry to edit it: its draft and what is published, each one or
   * null, in the current structure of the collection.
   */
  const get = onEntry(async ({ collection, entry }) => {
    const current = (row: { content: string } | null) =>
      row && collection.migrate(collection.id, JSON.parse(row.content));
    return json(200, {
      ...describe(entry),
      borrador: current(entry.draft),
      publicado: current(entry.published),
    });
  });

  /** PUT /api/entradas/<coleccion>/<id> · Saves the draft, complete or not. The site does not change. */
  const save = changing(async ({ entries, entry, request, context }) => {
    const content = await readEntry(request);
    if (content instanceof Response) return content;
    return entries.saveDraft(entry, {
      content: JSON.stringify(content),
      at: new Date().toISOString(),
      by: context.user,
    });
  });

  /**
   * POST /api/entradas/<coleccion>/<id>/publicar · Publishes what the editor sends. If it does not match the
   * collection's schema, or another entry has its address, nothing changes and the errors are returned.
   */
  const publish = changing(
    async ({ collection, entries, entry, request, context }) => {
      const sent = await readEntry(request);
      if (sent instanceof Response) return sent;
      const r = collection.schema.safeParse(sent);
      if (!r.success)
        return json(400, { error: "invalid", errores: readErrors(r.error) });
      const result = await entries.publish(entry, {
        schemaVersion: collection.version,
        address: r.data.direccion,
        date: r.data.fecha,
        // What the schema knows: a field it does not have would be public without anyone seeing it
        content: JSON.stringify(r.data),
        at: new Date().toISOString(),
        by: context.user,
        keep: HISTORY_MAX,
      });
      if (result === "address")
        return json(400, {
          error: "invalid",
          errores: [{ ruta: "direccion", mensaje: messages.addressTaken }],
        });
      if (result) rebuild(context);
      return result;
    },
  );

  /**
   * POST /api/entradas/<coleccion>/<id>/retirar · Takes it off the site. It stays in the editor: what was
   * published becomes its draft, unless it already had one.
   */
  const withdraw = changing(async ({ entries, entry, context }) => {
    if (!entry.published) return json(409, { error: "no_publicada" });
    const result = await entries.withdraw(entry, {
      at: new Date().toISOString(),
      by: context.user,
    });
    if (result) rebuild(context);
    return result;
  });

  /** DELETE /api/entradas/<coleccion>/<id>/borrador · Drops the changes: what is published stays. */
  const discard = changing(async ({ entries, entry }) =>
    entry.published
      ? entries.discardDraft(entry)
      : json(409, { error: "no_publicada" }),
  );

  /**
   * DELETE /api/entradas/<coleccion>/<id> · Deletes it for good, history included. Not while it is on the
   * site: it is withdrawn first.
   */
  const remove = changing(async ({ entries, entry }) => {
    if (entry.published) return json(409, { error: "publicada" });
    return (await entries.remove(entry)) ? json(200, { id: entry.id }) : null;
  });

  /** GET /api/entradas/<coleccion>/<id>/historial · Published versions, newest first. */
  const history = onEntry(async ({ entries, entry }) =>
    json(
      200,
      (await entries.listHistory(entry.id)).map((r) => ({
        version: r.version,
        publicadoEn: r.at,
        publicadoPor: r.by,
      })),
    ),
  );

  /**
   * GET /api/entradas/<coleccion>/<id>/historial/<version> · A published version, in the current structure.
   * To go back to it, the editor saves it as the draft.
   */
  const version = onEntry(async ({ collection, entries, entry, context }) => {
    const n = Number(context.params.version);
    const row =
      Number.isInteger(n) && n > 0
        ? await entries.getVersion(entry.id, n)
        : null;
    if (!row) return json(404, { error: "not_found" });
    return json(200, {
      version: n,
      contenido: collection.migrate(collection.id, JSON.parse(row.content)),
      publicadoEn: row.at,
      publicadoPor: row.by,
    });
  });

  return {
    list,
    create,
    get,
    save,
    publish,
    withdraw,
    discard,
    remove,
    history,
    version,
  };
}
