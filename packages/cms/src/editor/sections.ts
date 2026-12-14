/**
 * The catalog of the page builder: which sections can be added (grouped for the gallery) and deleted,
 * the new ids, the new sections and the optional parts of each type.
 */
import { config, type GalleryEntry } from "./config.ts";
import { initialValue } from "./initial.ts";
import { fieldLabel } from "./labels.ts";
import type { Section } from "./model.ts";
import { getAt } from "./paths.ts";

type SectionType = string;

const sections = () => config().sections;
const schemaOf = (type: SectionType) => sections().jsonSchema(type);

export const isBasic = (t: SectionType) => sections().basic.includes(t);

/**
 * Special sections, fixed on their page (the form, for example): they are not created, duplicated or
 * deleted; they can be moved and hidden.
 */
export const isRemovable = (t: SectionType) =>
  !sections().fixedOnPage.includes(t);

/** An entry of the catalog: a type and, if it has one, its variant. */
export type CatalogEntry = GalleryEntry;

/** Variant of a section without the `variante` field. */
export const DEFAULT_VARIANT = () => sections().defaultVariant;

/** Variant of a section: its `variante` field or, if the type keeps it in another field, that one. */
export const variantOf = (s: Section): string | undefined =>
  sections().variantField?.[s.tipo]?.get(s) ??
  (typeof s.variante === "string" ? s.variante : undefined) ??
  DEFAULT_VARIANT()[s.tipo];

/** Styles of each type with variants, to choose them in Settings. */
export const VARIANTS = (): Record<string, { value: string; name: string }[]> =>
  Object.fromEntries(
    Object.entries(sections().variants).map(([type, v]) => [
      type,
      v.map((x) => ({ value: x.value, name: x.name })),
    ]),
  );

/**
 * The «Agregar sección» gallery, by groups. Entries without a variant of a basic type bring their
 * example text; the others, a copy of the one the site already uses.
 */
export const CATALOG = () => sections().gallery;

/** Format of an id: lowercase without accents, numbers and hyphens. It is also the anchor (#id). */
export const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Problem of an id typed in Settings, or null if it is fine. */
export function idProblem(value: string, others: string[]): string | null {
  if (!value) return "Escribe un identificador.";
  if (!VALID_ID.test(value))
    return "Solo minúsculas sin tildes, números y guiones (por ejemplo: «nuestros-valores»).";
  if (others.includes(value))
    return "Ya hay otra sección con este identificador.";
  return null;
}

/** Turns a text into a valid id («Nuestros valores» → «nuestros-valores»). */
export const toId = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    // The line above leaves no two hyphens together: at most one at each end
    .replace(/^-|-$/g, "");

/** A new id, readable and unique on the page: «texto», «texto-2»… */
export function newId(type: string, taken: string[]) {
  const used = new Set(taken);
  if (!used.has(type)) return type;
  let n = 2;
  while (used.has(`${type}-${n}`)) n++;
  return `${type}-${n}`;
}

/**
 * A new section of a type, with the given id: a copy of `model` (one the site already uses, so it
 * looks as in the design and the text is changed on top) or, without a model, the basic one with its
 * example text.
 */
export function newSection(
  type: SectionType,
  id: string,
  model?: Section,
): Section {
  if (model) return { ...structuredClone(model), id, visible: true };
  return {
    ...(initialValue(schemaOf(type)) as object),
    ...sections().examples[type],
    id,
    tipo: type,
    visible: true,
  } as Section;
}

/** Copy of a section, with another id. */
export const duplicateSection = (s: Section, id: string): Section => ({
  ...structuredClone(s),
  id,
});

/** Fields that are not visible parts of the section: identity, visibility and design */
const NOT_PARTS = () => new Set(sections().notParts);

/** Text an optional part comes with when the section did not have it. */
const PART_VALUE = () => sections().partValues;

type Schema = { type?: string; properties?: Record<string, unknown> };

export type Part = {
  field: string;
  name: string;
  value: unknown;
  /** Required: it is hidden, but not removed (the title of the List) */
  fixed?: boolean;
};

/**
 * Optional parts of a type, taken from its schema (eyebrow, title, description, button…). In
 * Settings, «Mostrar» hides them or shows them again without losing the content (`ocultos`); if the
 * section does not have one, it is added with an example text.
 */
/**
 * Fields that do not go with a variant: the card with a photo has no button; the other one, neither
 * eyebrow nor photo. When switching variant they are kept in the document, but not offered or painted.
 */
const NOT_WITH_VARIANT = () => sections().notWithVariant;
export const notApplicable = (s: Section) =>
  NOT_WITH_VARIANT()[`${s.tipo}:${variantOf(s)}`] ?? [];

/** Required parts that are hidden without being removed (the WhatsApp button of the Cover). */
const FIXED = () => sections().fixedParts;

export function optionalParts(
  type: SectionType,
  variant?: string,
  /** Section of that type and variant: the missing parts are added with their content */
  example?: Section,
): Part[] {
  const schema = schemaOf(type) as {
    properties?: Record<string, Schema>;
    required?: string[];
  };
  const required = new Set(schema.required ?? []);
  // Required ones that can be hidden, not removed
  const fixed: Part[] = (FIXED()[type] ?? []).map((f) => ({
    field: f.field,
    name: f.name,
    value: "",
    fixed: true,
  }));
  return fixed.concat(
    Object.entries(schema.properties ?? {})
      .filter(
        ([k, sub]) =>
          !required.has(k) &&
          !NOT_PARTS().has(k) &&
          sub.type !== "boolean" &&
          !NOT_WITH_VARIANT()[
            `${type}:${variant ?? DEFAULT_VARIANT()[type]}`
          ]?.includes(k),
      )
      .map(([k, sub]) => ({
        field: k,
        name: fieldLabel(k),
        // The button of the final Call to action is a WhatsApp one: it carries a message, not a destination
        value:
          (example as Record<string, unknown> | undefined)?.[k] ??
          (k === "boton" && "mensaje" in ((sub as Schema).properties ?? {})
            ? structuredClone(sections().whatsappButton)
            : (PART_VALUE()[k] ?? initialValue(sub))),
      })),
  );
}

type JsonSchema = {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
};

/**
 * Optional parts of an element («items.1»: the title of a card, or the subtitle of each of its
 * checks in the Icon columns). They are texts: they are added with an example one or removed (they
 * are not hidden: the whole element is). `field` is the path relative to the section.
 */
export function elementParts(s: Section, element: string): Part[] {
  let schema = schemaOf(s.tipo) as JsonSchema | undefined;
  for (const k of element.split("."))
    schema = /^\d+$/.test(k) ? schema?.items : schema?.properties?.[k];
  const out: Part[] = [];
  const walk = (sub: JsonSchema | undefined, value: unknown, path: string) => {
    if (!sub?.properties || !value || typeof value !== "object") return;
    const required = new Set(sub.required ?? []);
    for (const [k, p] of Object.entries(sub.properties)) {
      const x = (value as Record<string, unknown>)[k];
      if (
        p.type === "string" &&
        !required.has(k) &&
        !NOT_PARTS().has(k) &&
        k !== "destino"
      )
        out.push({
          field: `${path}.${k}`,
          name: fieldLabel(k),
          value: PART_VALUE()[k] ?? "Escribe aquí",
        });
      else if (p.type === "array" && Array.isArray(x))
        x.forEach((y, i) => walk(p.items, y, `${path}.${k}.${i}`));
    }
  };
  walk(schema, getAt(s, element), element);
  return out;
}

/**
 * Element of a section a field belongs to (path relative to the section): an element of a list
 * («items.2.icono» → «items.2») or a part with fields («boton.destino» → «boton»). The fields of the
 * section itself («alineacion», «titulo») belong to no element.
 */
export function elementOf(path: string): string | null {
  const [a, b] = path.split(".");
  if (b === undefined) return null;
  return /^\d+$/.test(b) ? `${a}.${b}` : a;
}

/** Is the part hidden on the site? */
export const isHidden = (s: Section, field: string) =>
  (s.ocultos ?? []).includes(field);

/**
 * The section with another variant. What the new variant needs and the section does not have (the
 * photo of the card with a photo, the button of the other) is taken from `example`, a section of that variant.
 */
/** What each variant needs and takes from the example if the section does not have it. */
const TO_COMPLETE = () => sections().completeOnVariant;

export function withVariant(
  s: Section,
  variant: string,
  example: Section,
): Section {
  const own = sections().variantField?.[s.tipo];
  const newSection = (
    own
      ? own.set(s, variant)
      : {
          ...s,
          variante: variant === DEFAULT_VARIANT()[s.tipo] ? undefined : variant,
        }
  ) as Record<string, unknown>;
  const e = example as Record<string, unknown>;
  for (const field of TO_COMPLETE()[s.tipo] ?? [])
    if (newSection[field] === undefined && e[field] !== undefined)
      newSection[field] = structuredClone(e[field]);
  return newSection as Section;
}
