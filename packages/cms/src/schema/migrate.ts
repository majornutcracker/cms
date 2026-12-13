/**
 * Schema migrations of the documents. Each document stores the version of the structure it was written
 * with; when a site changes that structure, it raises its version and adds a step that turns a document
 * of the previous version into the next one. Applying the steps in order brings anything already
 * published to the current version. No zod: sites run it without loading their schemas.
 */

/** Field of a document that holds its schema version. Part of the stored data: it does not change. */
export const VERSION_FIELD = "esquema";

export type Doc = Record<string, unknown>;

/** Turns a document of version `n` (its key in `steps`) into one of version `n + 1`. */
export type MigrationStep = (id: string, doc: Doc) => Doc;

/**
 * The migration function of a site: it applies `steps` in order and returns the document in `version`,
 * or the document untouched if it cannot get there (an unknown version).
 */
export function createMigration(options: {
  version: number;
  steps: Record<number, MigrationStep>;
}) {
  const { version, steps } = options;
  const from = Object.keys(steps)
    .map(Number)
    .sort((a, b) => a - b);
  return (id: string, doc: unknown): unknown => {
    if (!doc || typeof doc !== "object") return doc;
    let d = doc as Doc;
    for (const v of from) if (d[VERSION_FIELD] === v) d = steps[v](id, d);
    return d[VERSION_FIELD] === version ? d : doc;
  };
}
