/**
 * Read and change a field of a document by its path (`secciones.2.items.0.titulo`). Changes copy only
 * the way to the field: the rest of the document is shared.
 */
const partes = (ruta: string) => (ruta ? ruta.split(".") : []);

export function getAt(doc: unknown, ruta: string): unknown {
  let v = doc;
  for (const p of partes(ruta)) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<string, unknown>)[p];
  }
  return v;
}

export function setAt<T>(doc: T, ruta: string, valor: unknown): T {
  const [p, ...resto] = partes(ruta);
  if (p === undefined) return valor as T;
  const hijo = setAt(
    (doc as Record<string, unknown>)[p],
    resto.join("."),
    valor,
  );
  if (Array.isArray(doc)) {
    const copia = [...doc];
    copia[Number(p)] = hijo;
    return copia as T;
  }
  return { ...(doc as object), [p]: hijo } as T;
}
