/**
 * Entries of the collections on D1. Each change carries the revision it starts from in its WHERE, so an
 * entry someone else changed in the meantime is left as it is: no reading first, no race.
 */
import type {
  EntryRevision,
  EntryRow,
  EntryStore,
} from "@majornutcracker/cms/server";
import { noTables } from "./errors.ts";

type Row = {
  id: string;
  version: number;
  revision: number;
  creado_en: string;
  direccion: string | null;
  contenido: string | null;
  publicado_en: string | null;
  publicado_por: string | null;
  borrador: string | null;
  guardado_en: string | null;
  guardado_por: string | null;
};

const COLUMNS =
  "id, version, revision, creado_en, direccion, contenido, publicado_en, publicado_por, borrador, guardado_en, guardado_por";

/** For the list: whether there is content, without bringing it. */
const LIGHT_COLUMNS = COLUMNS.replace(
  "contenido,",
  "CASE WHEN contenido IS NULL THEN NULL ELSE '' END AS contenido,",
).replace(
  "borrador,",
  "CASE WHEN borrador IS NULL THEN NULL ELSE '' END AS borrador,",
);

const entryOf = (r: Row): EntryRow => ({
  id: r.id,
  version: r.version,
  revision: r.revision,
  createdAt: r.creado_en,
  address: r.direccion,
  draft:
    r.borrador === null
      ? null
      : { content: r.borrador, at: r.guardado_en!, by: r.guardado_por! },
  published:
    r.contenido === null
      ? null
      : { content: r.contenido, at: r.publicado_en!, by: r.publicado_por! },
});

/** Two published entries of a collection cannot have the same address (its UNIQUE constraint). */
const addressTaken = (e: unknown) =>
  /UNIQUE constraint failed: cms_entrada\.coleccion/.test(String(e));

/** The entry, only in the revision the change starts from. Its values are always ?1 and ?2. */
const THIS_REVISION = "WHERE id = ?1 AND revision = ?2";

export function d1Entries(
  db: D1Database,
  ensure: () => Promise<unknown>,
): EntryStore {
  /** One change to one entry. */
  async function change(
    entry: EntryRevision,
    set: string,
    values: unknown[] = [],
    where = "",
  ) {
    await ensure();
    const r = await db
      .prepare(
        `UPDATE cms_entrada SET ${set}, revision = revision + 1 ${THIS_REVISION} ${where} RETURNING ${COLUMNS}`,
      )
      .bind(entry.id, entry.revision, ...values)
      .first<Row>();
    return r ? entryOf(r) : null;
  }

  return {
    async list(collection) {
      await ensure();
      const { results } = await db
        .prepare(
          `SELECT ${LIGHT_COLUMNS},
             json_extract(COALESCE(borrador, contenido), '$.titulo') AS titulo,
             json_extract(COALESCE(borrador, contenido), '$.fecha') AS fecha_editada
           FROM cms_entrada WHERE coleccion = ?1
           ORDER BY COALESCE(guardado_en, publicado_en) DESC, id`,
        )
        .bind(collection)
        .all<Row & { titulo: unknown; fecha_editada: unknown }>();
      // A draft can hold anything: only a text is a title
      const textOf = (v: unknown) => (typeof v === "string" ? v : null);
      return results.map((r) => ({
        ...entryOf(r),
        title: textOf(r.titulo),
        date: textOf(r.fecha_editada),
      }));
    },

    async get(collection, id) {
      await ensure();
      const r = await db
        .prepare(
          `SELECT ${COLUMNS} FROM cms_entrada WHERE id = ?1 AND coleccion = ?2`,
        )
        .bind(id, collection)
        .first<Row>();
      return r ? entryOf(r) : null;
    },

    async create({ id, collection, draft, at, by }) {
      await ensure();
      const r = await db
        .prepare(
          `INSERT INTO cms_entrada (id, coleccion, version, revision, creado_en, borrador, guardado_en, guardado_por)
           VALUES (?1, ?2, 0, 1, ?4, ?3, ?4, ?5) RETURNING ${COLUMNS}`,
        )
        .bind(id, collection, draft, at, by)
        .first<Row>();
      return entryOf(r!);
    },

    saveDraft: (entry, { content, at, by }) =>
      change(entry, "borrador = ?3, guardado_en = ?4, guardado_por = ?5", [
        content,
        at,
        by,
      ]),

    async publish(entry, v) {
      await ensure();
      const { id, revision } = entry;
      try {
        // In one transaction. The entry goes last: until then, its revision is the one they all check
        const results = await db.batch<Row>([
          db
            .prepare(
              `INSERT INTO cms_entrada_historial
               SELECT id, version + 1, ?3, ?4, ?5, ?6 FROM cms_entrada ${THIS_REVISION}`,
            )
            .bind(id, revision, v.schemaVersion, v.content, v.at, v.by),
          db
            .prepare(
              `DELETE FROM cms_entrada_historial WHERE id = ?1 AND version <=
               (SELECT version + 1 - ?3 FROM cms_entrada ${THIS_REVISION})`,
            )
            .bind(id, revision, v.keep),
          db
            .prepare(
              `INSERT OR REPLACE INTO cms_entrada_ruta
               SELECT coleccion, ?3, id FROM cms_entrada ${THIS_REVISION}`,
            )
            .bind(id, revision, v.address),
          db
            .prepare(
              `UPDATE cms_entrada SET version = version + 1, revision = revision + 1, direccion = ?3,
                 fecha = ?4, contenido = ?5, publicado_en = ?6, publicado_por = ?7,
                 borrador = NULL, guardado_en = NULL, guardado_por = NULL
               ${THIS_REVISION} RETURNING ${COLUMNS}`,
            )
            .bind(id, revision, v.address, v.date, v.content, v.at, v.by),
        ]);
        const row = results[3].results[0];
        return row ? entryOf(row) : null;
      } catch (e) {
        if (addressTaken(e)) return "address";
        throw e;
      }
    },

    withdraw: (entry, { at, by }) =>
      change(
        entry,
        `borrador = COALESCE(borrador, contenido), guardado_en = COALESCE(guardado_en, ?3),
         guardado_por = COALESCE(guardado_por, ?4), contenido = NULL, direccion = NULL, fecha = NULL,
         publicado_en = NULL, publicado_por = NULL`,
        [at, by],
        "AND contenido IS NOT NULL",
      ),

    discardDraft: (entry) =>
      change(
        entry,
        "borrador = NULL, guardado_en = NULL, guardado_por = NULL",
        [],
        "AND contenido IS NOT NULL",
      ),

    async remove({ id, revision }) {
      await ensure();
      const deletable = `(SELECT id FROM cms_entrada ${THIS_REVISION} AND contenido IS NULL)`;
      const results = await db.batch<{ id: string }>([
        db
          .prepare(`DELETE FROM cms_entrada_historial WHERE id = ${deletable}`)
          .bind(id, revision),
        db
          .prepare(`DELETE FROM cms_entrada_ruta WHERE entrada = ${deletable}`)
          .bind(id, revision),
        db
          .prepare(
            `DELETE FROM cms_entrada ${THIS_REVISION} AND contenido IS NULL RETURNING id`,
          )
          .bind(id, revision),
      ]);
      return results[2].results.length > 0;
    },

    async listHistory(id) {
      await ensure();
      const { results } = await db
        .prepare(
          "SELECT version, publicado_en, publicado_por FROM cms_entrada_historial WHERE id = ?1 ORDER BY version DESC",
        )
        .bind(id)
        .all<{
          version: number;
          publicado_en: string;
          publicado_por: string;
        }>();
      return results.map((r) => ({
        version: r.version,
        at: r.publicado_en,
        by: r.publicado_por,
      }));
    },

    async getVersion(id, version) {
      await ensure();
      const r = await db
        .prepare(
          "SELECT contenido, publicado_en, publicado_por FROM cms_entrada_historial WHERE id = ?1 AND version = ?2",
        )
        .bind(id, version)
        .first<{
          contenido: string;
          publicado_en: string;
          publicado_por: string;
        }>();
      return r
        ? {
            version,
            content: r.contenido,
            at: r.publicado_en,
            by: r.publicado_por,
          }
        : null;
    },

    async published(collection, { limit, offset }) {
      try {
        const [count, page] = await db.batch<Record<string, unknown>>([
          db
            .prepare(
              "SELECT COUNT(*) AS n FROM cms_entrada WHERE coleccion = ?1 AND contenido IS NOT NULL",
            )
            .bind(collection),
          db
            .prepare(
              `SELECT id, version, publicado_en, json_set(contenido, '$.cuerpo', '') AS contenido
               FROM cms_entrada WHERE coleccion = ?1 AND contenido IS NOT NULL
               ORDER BY fecha DESC, creado_en DESC, id LIMIT ?2 OFFSET ?3`,
            )
            .bind(collection, limit, offset),
        ]);
        const rows = page.results as Pick<
          Row,
          "id" | "version" | "publicado_en" | "contenido"
        >[];
        return {
          total: Number(count.results[0].n),
          entries: rows.map((r) => ({
            id: r.id,
            version: r.version,
            at: r.publicado_en!,
            content: r.contenido!,
          })),
        };
      } catch (e) {
        // New database: the editor creates the tables. Until then, nothing is published
        if (noTables(e)) return { total: 0, entries: [] };
        throw e;
      }
    },

    async publishedAt(collection, address) {
      try {
        const r = await db
          .prepare(
            `SELECT e.id, e.version, e.publicado_en, e.contenido FROM cms_entrada_ruta r
             JOIN cms_entrada e ON e.id = r.entrada
             WHERE r.coleccion = ?1 AND r.direccion = ?2 AND e.contenido IS NOT NULL`,
          )
          .bind(collection, address)
          .first<{
            id: string;
            version: number;
            publicado_en: string;
            contenido: string;
          }>();
        return r
          ? {
              id: r.id,
              version: r.version,
              at: r.publicado_en,
              content: r.contenido,
            }
          : null;
      } catch (e) {
        if (noTables(e)) return null;
        throw e;
      }
    },
  };
}
