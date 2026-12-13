/**
 * Changing a section's id changes its anchor (#id). So that no button or link breaks, every reference
 * is updated: `#id` on the same page, `/ruta#id` in any document (also inside a Markdown link of the
 * legal pages) and the navigations that store the anchor of each section of a page
 * (`anchorReferences` of the configuration).
 */
import { config } from "./config.ts";

/** Replaces in each text of `v`; returns the same object if nothing changed. */
function reemplazar(
  v: unknown,
  f: (texto: string, clave: string | null) => string,
  clave: string | null = null,
): unknown {
  if (typeof v === "string") return f(v, clave);
  if (Array.isArray(v)) {
    const n = v.map((x) => reemplazar(x, f, clave));
    return n.some((x, i) => x !== v[i]) ? n : v;
  }
  if (v && typeof v === "object") {
    let cambio = false;
    const n: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      n[k] = reemplazar(x, f, k);
      if (n[k] !== x) cambio = true;
    }
    return cambio ? n : v;
  }
  return v;
}

/**
 * Documents that change when the section `viejo` → `nuevo` of the page `docId` is renamed (without
 * the section itself, which the caller changes). Only brings the ones that changed.
 */
export function renameReferences(
  docs: Record<string, unknown>,
  docId: string,
  viejo: string,
  nuevo: string,
): Record<string, unknown> {
  const { documents, anchorReferences } = config();
  const ruta = documents.find((d) => d.id === docId)?.route;
  const conRuta = ruta !== undefined ? `${ruta}#${viejo}` : null;
  const out: Record<string, unknown> = {};
  for (const [id, doc] of Object.entries(docs)) {
    const n = reemplazar(doc, (t, clave) => {
      if (id === docId && t === `#${viejo}`) return `#${nuevo}`;
      if (conRuta && t === conRuta) return `${ruta}#${nuevo}`;
      // A navigation that stores the anchor of each section of a page
      if (
        t === viejo &&
        anchorReferences.some(
          (r) => r.docId === id && r.page === docId && r.key === clave,
        )
      )
        return nuevo;
      // Markdown links of the legal pages: [texto](/ruta#id)
      if (conRuta && t.includes(`(${conRuta})`))
        return t.split(`(${conRuta})`).join(`(${ruta}#${nuevo})`);
      return t;
    });
    if (n !== doc) out[id] = n;
  }
  return out;
}
