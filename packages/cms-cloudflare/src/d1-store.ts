/**
 * The core's `Store` on D1 (SQLite), over the cms_ tables. The editor's operations create the tables if
 * the database is new; the site's never do (without tables, it has nothing published). With a bucket,
 * the bytes of the images go to R2 (r2-images.ts); those already in D1 stay there and keep working.
 */
import type { Store } from "@majornutcracker/cms/server";
import { IN_BUCKET, r2Images } from "./r2-images.ts";
import {
  SQL_IMAGE,
  SQL_PROMOTION,
  SQL_PROMOTION_DRAFT,
  SQL_PUBLIC_DOCUMENT,
  SQL_STAMP,
  SQL_VERSIONS,
  TABLES,
} from "./tables.ts";

/** A database where nothing was ever published has no tables yet. */
const noTables = (e: unknown) => String(e).includes("no such table");

/** `?1, ?2…` for a list of values. */
const placeholders = (values: unknown[]) =>
  values.map((_, i) => `?${i + 1}`).join(",");

export function d1Store(db: D1Database, bucket?: R2Bucket): Store {
  const objects = r2Images(bucket);
  let ready: Promise<unknown> | undefined;
  /** Creates the tables (once per store, that is, per request). */
  const ensure = () =>
    (ready ??= db.batch(TABLES.map((sql) => db.prepare(sql))));

  return {
    documents: {
      async listPublished() {
        await ensure();
        const { results } = await db
          .prepare(
            "SELECT id, version, publicado_en, publicado_por FROM cms_documento",
          )
          .all<{
            id: string;
            version: number;
            publicado_en: string;
            publicado_por: string;
          }>();
        return results.map((r) => ({
          id: r.id,
          version: r.version,
          at: r.publicado_en,
          by: r.publicado_por,
        }));
      },

      async getPublished(id) {
        await ensure();
        const r = await db
          .prepare(
            "SELECT version, contenido, publicado_en, publicado_por FROM cms_documento WHERE id = ?1",
          )
          .bind(id)
          .first<{
            version: number;
            contenido: string;
            publicado_en: string;
            publicado_por: string;
          }>();
        return r
          ? {
              version: r.version,
              content: r.contenido,
              at: r.publicado_en,
              by: r.publicado_por,
            }
          : null;
      },

      async getStamp(id) {
        await ensure();
        const r = await db.prepare(SQL_STAMP).bind(id).first<{
          version: number;
          publicado_por: string;
          publicado_en: string;
        }>();
        return r
          ? { version: r.version, at: r.publicado_en, by: r.publicado_por }
          : null;
      },

      async listHistory(id) {
        await ensure();
        const { results } = await db
          .prepare(
            "SELECT version, publicado_en, publicado_por FROM cms_historial WHERE id = ?1 ORDER BY version DESC",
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
            "SELECT contenido, publicado_en, publicado_por FROM cms_historial WHERE id = ?1 AND version = ?2",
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

      async publish({ id, schemaVersion, content, at, by, keep }) {
        await ensure();
        const row = await db
          .prepare("SELECT MAX(version) AS v FROM cms_historial WHERE id = ?1")
          .bind(id)
          .first<{ v: number | null }>();
        const version = (row?.v ?? 0) + 1;
        // History, published version and trimming of the history, in one transaction
        await db.batch([
          db
            .prepare(
              "INSERT INTO cms_historial VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            )
            .bind(id, version, schemaVersion, content, at, by),
          db
            .prepare(
              `INSERT INTO cms_documento VALUES (?1, ?2, ?3, ?4, ?5, ?6)
               ON CONFLICT (id) DO UPDATE SET version = ?2, esquema = ?3, contenido = ?4,
               publicado_en = ?5, publicado_por = ?6`,
            )
            .bind(id, version, schemaVersion, content, at, by),
          db
            .prepare(
              "DELETE FROM cms_historial WHERE id = ?1 AND version <= ?2",
            )
            .bind(id, version - keep),
        ]);
        return version;
      },

      async publishedVersions() {
        try {
          const { results } = await db.prepare(SQL_VERSIONS).all<{
            id: string;
            version: number;
            esquema: number;
            publicado_en: string;
          }>();
          return results.map((r) => ({
            id: r.id,
            version: r.version,
            schemaVersion: r.esquema,
            at: r.publicado_en,
          }));
        } catch (e) {
          // New database: the editor creates the tables. Until then, nothing is published
          if (noTables(e)) return [];
          throw e;
        }
      },

      async publicVersion(id, version, since) {
        const r = await db
          .prepare(SQL_PUBLIC_DOCUMENT)
          .bind(id, version, since)
          .first<{ contenido: string }>();
        return r ? r.contenido : null;
      },
    },

    promotion: {
      async read() {
        await ensure();
        const [published, draft] = await db.batch<Record<string, string>>([
          db.prepare(SQL_PROMOTION),
          db.prepare(SQL_PROMOTION_DRAFT),
        ]);
        const p = published.results[0];
        const d = draft.results[0];
        return {
          published: p
            ? { content: p.contenido, at: p.publicado_en, by: p.publicado_por }
            : null,
          draft: d
            ? { content: d.contenido, at: d.guardado_en, by: d.guardado_por }
            : null,
        };
      },

      async moveLegacyToDraft() {
        await db.batch([
          db.prepare(
            `INSERT OR IGNORE INTO cms_promocion_edicion
             SELECT id, contenido, publicado_en, publicado_por FROM cms_promocion WHERE id = 1`,
          ),
          db.prepare("DELETE FROM cms_promocion WHERE id = 1"),
        ]);
      },

      async write({ addImages, published, draft, keepImages, log }) {
        // First the new bytes and at the end the deleted ones: an image D1 knows always has its object
        const dataOf = await objects.put(addImages);
        const removeUnused = keepImages.length
          ? db
              .prepare(
                `DELETE FROM cms_imagen WHERE id NOT IN (${placeholders(keepImages)}) RETURNING id, datos = '' AS en_r2`,
              )
              .bind(...keepImages)
          : db.prepare(
              "DELETE FROM cms_imagen RETURNING id, datos = '' AS en_r2",
            );
        const [removed] = await db.batch<{ id: string; en_r2: number }>([
          removeUnused,
          ...addImages.map((i) =>
            db
              .prepare("INSERT INTO cms_imagen VALUES (?1, ?2, ?3, ?4, ?5)")
              .bind(i.id, i.type, dataOf(i), i.bytes, i.createdAt),
          ),
          ...(published === null
            ? [db.prepare("DELETE FROM cms_promocion WHERE id = 1")]
            : published
              ? [
                  db
                    .prepare(
                      `INSERT INTO cms_promocion VALUES (1, ?1, ?2, ?3, ?4)
                       ON CONFLICT (id) DO UPDATE SET contenido = ?1, sello = ?2, publicado_en = ?3, publicado_por = ?4`,
                    )
                    .bind(
                      published.content,
                      published.stamp,
                      published.at,
                      published.by,
                    ),
                ]
              : []),
          ...(draft
            ? [
                db
                  .prepare(
                    `INSERT INTO cms_promocion_edicion VALUES (1, ?1, ?2, ?3)
                     ON CONFLICT (id) DO UPDATE SET contenido = ?1, guardado_en = ?2, guardado_por = ?3`,
                  )
                  .bind(draft.content, draft.at, draft.by),
              ]
            : []),
          db
            .prepare(
              "INSERT INTO cms_registro (en, por, accion) VALUES (?1, ?2, ?3)",
            )
            .bind(log.at, log.by, log.action),
          db
            .prepare(
              "DELETE FROM cms_registro WHERE id <= (SELECT MAX(id) FROM cms_registro) - ?1",
            )
            .bind(log.keep),
        ]);
        await objects.remove(
          removed.results.filter((r) => r.en_r2).map((r) => r.id),
        );
      },

      async readPublished() {
        try {
          const r = await db
            .prepare(SQL_PROMOTION)
            .first<{ contenido: string; sello: string }>();
          return r ? { content: r.contenido, stamp: r.sello } : null;
        } catch (e) {
          // New database: the editor creates the tables. Until then, there is no promotion
          if (noTables(e)) return null;
          throw e;
        }
      },
    },

    images: {
      async existing(ids) {
        const { results } = await db
          .prepare(
            `SELECT id FROM cms_imagen WHERE id IN (${placeholders(ids)})`,
          )
          .bind(...ids)
          .all<{ id: string }>();
        return results.map((r) => r.id);
      },

      async getMany(ids) {
        const { results } = await db
          .prepare(
            `SELECT id, tipo, datos FROM cms_imagen WHERE id IN (${placeholders(ids)})`,
          )
          .bind(...ids)
          .all<{ id: string; tipo: string; datos: string }>();
        const images = await Promise.all(
          results.map(async (r) => ({
            id: r.id,
            type: r.tipo,
            data: r.datos === IN_BUCKET ? await objects.base64(r.id) : r.datos,
          })),
        );
        return images.flatMap(({ data, ...i }) =>
          data === null ? [] : [{ ...i, data }],
        );
      },

      async get(id) {
        const r = await db
          .prepare(SQL_IMAGE)
          .bind(id)
          .first<{ tipo: string; datos: string }>();
        if (!r) return null;
        const data = r.datos === IN_BUCKET ? await objects.stream(id) : r.datos;
        return data === null ? null : { type: r.tipo, data };
      },
    },
  };
}
