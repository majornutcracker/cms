/** Initial value of a field from its JSON schema (a new section, a new element of a list). */
import type { JsonSchema } from "./config.ts";

/** anyOf of "" and a formatted text (optional fields): treated as the text. */
function resolve(e: JsonSchema): JsonSchema {
  if (e?.anyOf) {
    const useful = e.anyOf.find((x: JsonSchema) => x.const === undefined);
    return { ...useful, ...e, anyOf: undefined };
  }
  return e;
}

/** Initial value for a schema: its constant, its first option, or an empty value of its type. */
export function initialValue(e: JsonSchema): unknown {
  e = resolve(e);
  if (e.const !== undefined) return e.const;
  if (e.enum) return e.enum[0];
  switch (e.type) {
    case "object":
      return Object.fromEntries(
        (e.required ?? []).map((k: string) => [
          k,
          initialValue(e.properties[k]),
        ]),
      );
    case "array":
      return e.prefixItems
        ? e.prefixItems.map(initialValue)
        : Array.from({ length: e.minItems ?? 0 }, () => initialValue(e.items));
    case "boolean":
      return false;
    case "number":
    case "integer":
      return 0;
    default:
      return "";
  }
}
