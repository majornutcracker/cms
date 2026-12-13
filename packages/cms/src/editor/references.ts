/**
 * Changing a section's id changes its anchor (#id). So that no button or link breaks, every reference
 * is updated: `#id` on the same page, `/ruta#id` in any document (also inside a Markdown link of the
 * legal pages) and the navigations that store the anchor of each section of a page
 * (`anchorReferences` of the configuration).
 */
import { config } from "./config.ts";

/** Replaces in each text of `v`; returns the same object if nothing changed. */
function replace(
  v: unknown,
  f: (text: string, key: string | null) => string,
  key: string | null = null,
): unknown {
  if (typeof v === "string") return f(v, key);
  if (Array.isArray(v)) {
    const n = v.map((x) => replace(x, f, key));
    return n.some((x, i) => x !== v[i]) ? n : v;
  }
  if (v && typeof v === "object") {
    let change = false;
    const n: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      n[k] = replace(x, f, k);
      if (n[k] !== x) change = true;
    }
    return change ? n : v;
  }
  return v;
}

/**
 * Documents that change when the section `old` → `nextId` of the page `docId` is renamed (without
 * the section itself, which the caller changes). Only brings the ones that changed.
 */
export function renameReferences(
  docs: Record<string, unknown>,
  docId: string,
  old: string,
  nextId: string,
): Record<string, unknown> {
  const { documents, anchorReferences } = config();
  const route = documents.find((d) => d.id === docId)?.route;
  const withPath = route !== undefined ? `${route}#${old}` : null;
  const out: Record<string, unknown> = {};
  for (const [id, doc] of Object.entries(docs)) {
    const n = replace(doc, (t, key) => {
      if (id === docId && t === `#${old}`) return `#${nextId}`;
      if (withPath && t === withPath) return `${route}#${nextId}`;
      // A navigation that stores the anchor of each section of a page
      if (
        t === old &&
        anchorReferences.some(
          (r) => r.docId === id && r.page === docId && r.key === key,
        )
      )
        return nextId;
      // Markdown links of the legal pages: [texto](/ruta#id)
      if (withPath && t.includes(`(${withPath})`))
        return t.split(`(${withPath})`).join(`(${route}#${nextId})`);
      return t;
    });
    if (n !== doc) out[id] = n;
  }
  return out;
}
