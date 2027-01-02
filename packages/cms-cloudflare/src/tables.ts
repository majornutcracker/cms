/**
 * Content tables in D1 (cms_ prefix). The site reads them and the editor writes them. They create
 * themselves with CREATE TABLE IF NOT EXISTS: while none exists, the site uses the copy of the content
 * that comes with its build. Table and column names are the stored data: they do not change.
 *
 * - cms_documento: the published version of each document (what the site reads).
 * - cms_historial: every published version, the current one included, up to HISTORY_MAX per document.
 * - cms_promocion, cms_promocion_edicion and cms_imagen: the published promotion, the one being prepared
 *   in the editor (the site does not read it) and the images of both, without history. The data of an
 *   image is base64 text, or empty when its bytes are in R2 (r2-images.ts).
 * - cms_registro: who changed the promotion and when.
 * - cms_entrada: the entries of the collections, each one with what is published and its draft.
 * - cms_entrada_historial: the published versions of each entry, up to HISTORY_MAX.
 * - cms_entrada_ruta: every address an entry has had, to send the old ones to the current one.
 *
 * The drafts of the documents are not in D1: the editor keeps them in the browser, per document. The cms_borrador table
 * (until 2026-11-27) is no longer used nor created.
 */

export const TABLES = [
  `CREATE TABLE IF NOT EXISTS cms_documento (
    id TEXT PRIMARY KEY,
    version INTEGER NOT NULL,
    esquema INTEGER NOT NULL,
    contenido TEXT NOT NULL,
    publicado_en TEXT NOT NULL,
    publicado_por TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cms_historial (
    id TEXT NOT NULL,
    version INTEGER NOT NULL,
    esquema INTEGER NOT NULL,
    contenido TEXT NOT NULL,
    publicado_en TEXT NOT NULL,
    publicado_por TEXT NOT NULL,
    PRIMARY KEY (id, version)
  )`,
  // The published promotion (popup): a single row, replaced on publish (no history)
  `CREATE TABLE IF NOT EXISTS cms_promocion (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    contenido TEXT NOT NULL,
    sello TEXT NOT NULL,
    publicado_en TEXT NOT NULL,
    publicado_por TEXT NOT NULL
  )`,
  // The one prepared in the editor (draft): saving it does not change what is published
  `CREATE TABLE IF NOT EXISTS cms_promocion_edicion (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    contenido TEXT NOT NULL,
    guardado_en TEXT NOT NULL,
    guardado_por TEXT NOT NULL
  )`,
  // Its images, one per row: base64, or empty if the bytes are in R2. Those neither side uses any more are deleted
  `CREATE TABLE IF NOT EXISTS cms_imagen (
    id TEXT PRIMARY KEY,
    tipo TEXT NOT NULL,
    datos TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    creado_en TEXT NOT NULL
  )`,
  // Who saved, published or removed the promotion and when (it has no history). Queried in D1
  `CREATE TABLE IF NOT EXISTS cms_registro (
    id INTEGER PRIMARY KEY,
    en TEXT NOT NULL,
    por TEXT NOT NULL,
    accion TEXT NOT NULL
  )`,
  // direccion, fecha, contenido and publicado_*: what is on the site (NULL if it is not). borrador and
  // guardado_*: the changes that are not published (NULL without them). revision: +1 with every write
  `CREATE TABLE IF NOT EXISTS cms_entrada (
    id TEXT PRIMARY KEY,
    coleccion TEXT NOT NULL,
    version INTEGER NOT NULL,
    revision INTEGER NOT NULL,
    creado_en TEXT NOT NULL,
    direccion TEXT,
    fecha TEXT,
    contenido TEXT,
    publicado_en TEXT,
    publicado_por TEXT,
    borrador TEXT,
    guardado_en TEXT,
    guardado_por TEXT,
    UNIQUE (coleccion, direccion)
  )`,
  // The public list, newest first
  `CREATE INDEX IF NOT EXISTS cms_entrada_lista
    ON cms_entrada (coleccion, fecha DESC, creado_en DESC) WHERE contenido IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS cms_entrada_historial (
    id TEXT NOT NULL,
    version INTEGER NOT NULL,
    esquema INTEGER NOT NULL,
    contenido TEXT NOT NULL,
    publicado_en TEXT NOT NULL,
    publicado_por TEXT NOT NULL,
    PRIMARY KEY (id, version)
  )`,
  `CREATE TABLE IF NOT EXISTS cms_entrada_ruta (
    coleccion TEXT NOT NULL,
    direccion TEXT NOT NULL,
    entrada TEXT NOT NULL,
    PRIMARY KEY (coleccion, direccion)
  )`,
];

/** The published promotion. */
export const SQL_PROMOTION =
  "SELECT contenido, sello, publicado_en, publicado_por FROM cms_promocion WHERE id = 1";
/** The promotion being prepared in the editor, not published yet. */
export const SQL_PROMOTION_DRAFT =
  "SELECT contenido, guardado_en, guardado_por FROM cms_promocion_edicion WHERE id = 1";
/** One image of the promotion. */
export const SQL_IMAGE = "SELECT tipo, datos FROM cms_imagen WHERE id = ?1";

/** Published version of each document. */
export const SQL_VERSIONS =
  "SELECT id, version, esquema, publicado_en FROM cms_documento";
/**
 * One version of a document, if it is the published one or it was until the date ?3 (whoever asked for
 * the versions right before a publication still gets the previous one). The rest are not public: the
 * history belongs to the editor.
 */
export const SQL_PUBLIC_DOCUMENT = `SELECT h.contenido FROM cms_historial h
  JOIN cms_documento d ON d.id = h.id
  WHERE h.id = ?1 AND h.version = ?2 AND (
    h.version = d.version OR EXISTS (
      SELECT 1 FROM cms_historial s
      WHERE s.id = h.id AND s.version = h.version + 1 AND s.publicado_en > ?3
    )
  )`;

/** Published version of a document and who published it. */
export const SQL_STAMP =
  "SELECT version, publicado_por, publicado_en FROM cms_documento WHERE id = ?1";
