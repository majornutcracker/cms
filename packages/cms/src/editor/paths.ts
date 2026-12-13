/**
 * Read and change a field of a document by its path (`secciones.2.items.0.titulo`). Changes copy only
 * the way to the field: the rest of the document is shared.
 */
const parts = (path: string) => (path ? path.split(".") : []);

export function getAt(doc: unknown, path: string): unknown {
  let v = doc;
  for (const p of parts(path)) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<string, unknown>)[p];
  }
  return v;
}

export function setAt<T>(doc: T, path: string, value: unknown): T {
  const [p, ...rest] = parts(path);
  if (p === undefined) return value as T;
  const child = setAt(
    (doc as Record<string, unknown>)[p],
    rest.join("."),
    value,
  );
  if (Array.isArray(doc)) {
    const copy = [...doc];
    copy[Number(p)] = child;
    return copy as T;
  }
  return { ...(doc as object), [p]: child } as T;
}
