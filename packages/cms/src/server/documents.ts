/**
 * Documents in the editor: list, one, publish, history, one version and restore. Publishing validates
 * the document with its schema and stores it as a new version (keeping HISTORY_MAX per document).
 * Publishing or restoring rebuilds the site (`Deployer`).
 */
import type { z } from "zod";
import type { CmsConfig } from "./config.ts";
import type { Handler, HandlerContext } from "./context.ts";
import { json } from "./http.ts";
import { documentStamp, HISTORY_MAX } from "./protocol.ts";
import type { DocumentStore } from "./ports.ts";

/** Maximum size of a document (the biggest one of the first site is around 15 KB). */
export const MAX_BYTES = 256 * 1024;

/** The problems zod found, with their path («secciones.2.titulo»). */
export const readErrors = (error: z.ZodError) =>
  error.issues.map((e) => ({ ruta: e.path.join("."), mensaje: e.message }));

/** Validation errors with their path, or null if the value is valid. */
export function validationErrors(schema: z.ZodType, value: unknown) {
  const r = schema.safeParse(value);
  return r.success ? null : readErrors(r.error);
}

/**
 * Checks that nobody published the document since the editor started editing it (X-Sello header, see
 * `documentStamp`). Returns the 409 response if it changed, or null to go on. The header is required
 * (428).
 */
export async function conflict(
  documents: DocumentStore,
  id: string,
  request: Request,
) {
  const expected = request.headers.get("X-Sello");
  if (expected === null) return json(428, { error: "sello" });
  const s = await documents.getStamp(id);
  const current = documentStamp(s?.version ?? null);
  if (current === expected) return null;
  return json(409, {
    error: "conflicto",
    sello: current,
    por: s?.by ?? null,
    en: s?.at ?? null,
  });
}

export function documentHandlers(config: CmsConfig) {
  const definitions = new Map(config.documents.map((d) => [d.id, d]));

  /** Publishes a validated document as a new version and asks for a new build. */
  async function publish(
    documents: DocumentStore,
    id: string,
    content: unknown,
    { user, deployer, background }: HandlerContext,
  ) {
    const at = new Date().toISOString();
    const version = await documents.publish({
      id,
      schemaVersion: config.schemaVersion,
      content: JSON.stringify(content),
      at,
      by: user,
      keep: HISTORY_MAX,
    });
    if (deployer) background(deployer.deploy());
    return json(200, {
      version,
      publicadoEn: at,
      publicadoPor: user,
      despliegue: !!deployer,
    });
  }

  /**
   * GET /api/documentos · The documents with their published version and stamp (the editor compares it
   * to know whether someone else published).
   */
  const list: Handler = async (_request, { store }) => {
    if (!store) return json(500, { error: "config" });
    const rows = await store.documents.listPublished();
    const published = new Map(rows.map((r) => [r.id, r]));
    return json(
      200,
      config.documents.map((d) => ({
        id: d.id,
        nombre: d.name,
        clase: d.kind,
        ruta: d.route,
        version: published.get(d.id)?.version ?? null,
        publicadoEn: published.get(d.id)?.at ?? null,
        publicadoPor: published.get(d.id)?.by ?? null,
        sello: documentStamp(published.get(d.id)?.version ?? null),
      })),
    );
  };

  /**
   * GET /api/documentos/<id> · The document to edit it: what is published (if anything) and the content
   * in the repository, which is what the site shows until something is published. The draft lives in
   * the browser.
   */
  const get: Handler = async (_request, { store, params }) => {
    const id = params.id;
    const definition = definitions.get(id);
    if (!definition) return json(404, { error: "not_found" });
    if (!store) return json(500, { error: "config" });
    const p = await store.documents.getPublished(id);
    return json(200, {
      id,
      base: definition.initial,
      publicado: p
        ? {
            version: p.version,
            contenido: JSON.parse(p.content),
            publicadoEn: p.at,
            publicadoPor: p.by,
          }
        : null,
    });
  };

  /**
   * POST /api/documentos/<id>/publicar · Publishes what the editor sends (the draft it kept in the
   * browser) as a new version. If it does not match its schema, nothing is published and the errors
   * are returned. X-Sello (required) checks that nobody published first (409).
   */
  const publishHandler: Handler = async (request, context) => {
    const { store, params } = context;
    const id = params.id;
    const definition = definitions.get(id);
    if (!definition) return json(404, { error: "not_found" });
    if (!store) return json(500, { error: "config" });
    const text = await request.text();
    if (text.length > MAX_BYTES) return json(413, { error: "too_large" });
    let content: unknown;
    try {
      content = JSON.parse(text);
      if (config.beforePublish) content = config.beforePublish(id, content);
    } catch {
      return json(400, { error: "json" });
    }
    const other = await conflict(store.documents, id, request);
    if (other) return other;
    const errors = validationErrors(definition.schema, content);
    if (errors) return json(400, { error: "invalid", errores: errors });
    return publish(store.documents, id, content, context);
  };

  /** GET /api/documentos/<id>/historial · Published versions, newest first. */
  const history: Handler = async (_request, { store, params }) => {
    const id = params.id;
    if (!definitions.has(id)) return json(404, { error: "not_found" });
    if (!store) return json(500, { error: "config" });
    const rows = await store.documents.listHistory(id);
    return json(
      200,
      rows.map((r) => ({
        version: r.version,
        publicadoEn: r.at,
        publicadoPor: r.by,
      })),
    );
  };

  /** GET /api/documentos/<id>/historial/<version> · The content of a published version. */
  const version: Handler = async (_request, { store, params }) => {
    const id = params.id;
    const n = Number(params.version);
    if (!definitions.has(id) || !Number.isInteger(n) || n < 1)
      return json(404, { error: "not_found" });
    if (!store) return json(500, { error: "config" });
    const row = await store.documents.getVersion(id, n);
    if (!row) return json(404, { error: "not_found" });
    return json(200, {
      version: n,
      contenido: JSON.parse(row.content) as unknown,
      publicadoEn: row.at,
      publicadoPor: row.by,
    });
  };

  /**
   * POST /api/documentos/<id>/restaurar { version } · Goes back to an older version by publishing it as
   * a new one: the history is not rewritten. Like publishing, it rebuilds the site.
   */
  const restore: Handler = async (request, context) => {
    const { store, params } = context;
    const id = params.id;
    const definition = definitions.get(id);
    if (!definition) return json(404, { error: "not_found" });
    if (!store) return json(500, { error: "config" });
    // The body can be any JSON, null included
    const body = (await request.json().catch(() => null)) as {
      version?: unknown;
    } | null;
    const n = body?.version;
    if (!Number.isInteger(n)) return json(400, { error: "version" });
    const row = await store.documents.getVersion(id, n as number);
    if (!row) return json(404, { error: "not_found" });
    // An old version may have an older schema: it is brought to the current one before publishing
    const content = config.migrate(id, JSON.parse(row.content));
    const errors = validationErrors(definition.schema, content);
    if (errors) return json(400, { error: "invalid", errores: errors });
    return publish(store.documents, id, content, context);
  };

  return { list, get, publish: publishHandler, history, version, restore };
}
