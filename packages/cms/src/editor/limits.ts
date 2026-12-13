/**
 * Limits a schema puts on a field: how many elements a list accepts (templates have lists of a fixed
 * size) and how many characters a text. They are read from the document's JSON schema.
 */
import { toJsonSchema } from "../schema/fields.ts";
import { config } from "./config.ts";
import { getAt } from "./paths.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Schema = any;

const cache = new Map<string, Schema>();
const jsonSchema = (docId: string) => {
  if (!cache.has(docId))
    cache.set(docId, toJsonSchema(config().schemaOf(docId)));
  return cache.get(docId);
};

/** In a union (the sections, optional fields), the option that matches the value. */
function option(s: Schema, v: unknown): Schema {
  const ops = s?.anyOf ?? s?.oneOf;
  if (!ops) return s;
  const type = (v as { tipo?: string } | null)?.tipo;
  return (
    ops.find((o: Schema) => type && o.properties?.tipo?.const === type) ??
    ops.find(
      (o: Schema) =>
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
  fixed: boolean;
  /** Characters, in a text */
  maxLength?: number;
};

export function limitsOf(docId: string, doc: unknown, path: string): Limits {
  let s = jsonSchema(docId);
  let done = "";
  for (const p of path.split(".")) {
    s = option(s, getAt(doc, done));
    s =
      s?.type === "array"
        ? (s.prefixItems?.[Number(p)] ?? s.items)
        : s?.properties?.[p];
    done = done ? `${done}.${p}` : p;
  }
  s = option(s, getAt(doc, path));
  const min = s?.prefixItems?.length ?? s?.minItems ?? 0;
  const max = s?.prefixItems?.length ?? s?.maxItems ?? Infinity;
  // linea() and cuerpo() keep their limit as maxCaracteres (they count without the formatting)
  return {
    min,
    max,
    fixed: min === max,
    maxLength: s?.maxCaracteres ?? s?.maxLength,
  };
}
