/**
 * Limits a schema puts on a field: how many elements a list accepts (templates have lists of a fixed
 * size) and how many characters a text. They are read from the document's JSON schema.
 */
import { toJsonSchema as aJsonSchema } from "../schema/fields.ts";
import { config } from "./config.ts";
import { getAt } from "./paths.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Esquema = any;

const cache = new Map<string, Esquema>();
const esquemaJson = (docId: string) => {
  if (!cache.has(docId))
    cache.set(docId, aJsonSchema(config().schemaOf(docId)));
  return cache.get(docId);
};

/** In a union (the sections, optional fields), the option that matches the value. */
function opcion(s: Esquema, v: unknown): Esquema {
  const ops = s?.anyOf ?? s?.oneOf;
  if (!ops) return s;
  const tipo = (v as { tipo?: string } | null)?.tipo;
  return (
    ops.find((o: Esquema) => tipo && o.properties?.tipo?.const === tipo) ??
    ops.find(
      (o: Esquema) =>
        o.type === (Array.isArray(v) ? "array" : typeof v) &&
        o.const === undefined,
    ) ??
    ops[0]
  );
}

export type Limits = {
  min: number;
  max: number;
  /** List of a fixed size (the structure of a template): elements are not added or removed */
  fija: boolean;
  /** Characters, in a text */
  largo?: number;
};

export function limitsOf(docId: string, doc: unknown, ruta: string): Limits {
  let s = esquemaJson(docId);
  let hecho = "";
  for (const p of ruta.split(".")) {
    s = opcion(s, getAt(doc, hecho));
    s =
      s?.type === "array"
        ? (s.prefixItems?.[Number(p)] ?? s.items)
        : s?.properties?.[p];
    hecho = hecho ? `${hecho}.${p}` : p;
  }
  s = opcion(s, getAt(doc, ruta));
  const min = s?.prefixItems?.length ?? s?.minItems ?? 0;
  const max = s?.prefixItems?.length ?? s?.maxItems ?? Infinity;
  // linea() and cuerpo() keep their limit as maxCaracteres (they count without the formatting)
  return {
    min,
    max,
    fija: min === max,
    largo: s?.maxCaracteres ?? s?.maxLength,
  };
}
