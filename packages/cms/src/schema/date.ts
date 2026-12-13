/** Dates the server writes into a document when it is published (for example, «Last updated»). */

/** A long date («29 de noviembre de 2026» in `es-PE`) in the given time zone. */
export const longDate = (date: Date, locale: string, timeZone: string) =>
  date.toLocaleDateString(locale, {
    timeZone,
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/**
 * The document with `value` in `field` of every section of type `sectionType` (`doc.secciones`).
 * A document without sections is returned as it is.
 */
export function stampSections<T>(
  doc: T,
  sectionType: string,
  field: string,
  value: string,
): T {
  const d = doc as { secciones?: unknown };
  if (!Array.isArray(d.secciones)) return doc;
  return {
    ...doc,
    secciones: d.secciones.map((s: { tipo?: string }) =>
      s?.tipo === sectionType ? { ...s, [field]: value } : s,
    ),
  };
}
