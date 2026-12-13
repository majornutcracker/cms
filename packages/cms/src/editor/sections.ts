/**
 * The catalog of the page builder: which sections can be added (grouped for the gallery) and deleted,
 * the new ids, the new sections and the optional parts of each type.
 */
import { config, type GalleryEntry } from "./config.ts";
import { initialValue } from "./initial.ts";
import { fieldLabel } from "./labels.ts";
import type { Section as Seccion } from "./model.ts";
import { getAt } from "./paths.ts";

type TipoSeccion = string;

const secciones = () => config().sections;
const esquemaDe = (tipo: TipoSeccion) => secciones().jsonSchema(tipo);

export const isBasic = (t: TipoSeccion) => secciones().basic.includes(t);

/**
 * Special sections, fixed on their page (the form, for example): they are not created, duplicated or
 * deleted; they can be moved and hidden.
 */
export const isRemovable = (t: TipoSeccion) =>
  !secciones().fixedOnPage.includes(t);

/** An entry of the catalog: a type and, if it has one, its variant. */
export type CatalogEntry = GalleryEntry;

/** Variant of a section without the `variante` field. */
export const DEFAULT_VARIANT = () => secciones().defaultVariant;

/** Variant of a section: its `variante` field or, if the type keeps it in another field, that one. */
export const variantOf = (s: Seccion): string | undefined =>
  secciones().variantField?.[s.tipo]?.get(s) ??
  (typeof s.variante === "string" ? s.variante : undefined) ??
  DEFAULT_VARIANT()[s.tipo];

/** Styles of each type with variants, to choose them in Settings. */
export const VARIANTS = (): Record<
  string,
  { valor: string; nombre: string }[]
> =>
  Object.fromEntries(
    Object.entries(secciones().variants).map(([tipo, v]) => [
      tipo,
      v.map((x) => ({ valor: x.value, nombre: x.name })),
    ]),
  );

/**
 * The «Agregar sección» gallery, by groups. Entries without a variant of a basic type bring their
 * example text; the others, a copy of the one the site already uses.
 */
export const CATALOG = () => secciones().gallery;

/** Format of an id: lowercase without accents, numbers and hyphens. It is also the anchor (#id). */
export const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Problem of an id typed in Settings, or null if it is fine. */
export function idProblem(valor: string, otros: string[]): string | null {
  if (!valor) return "Escribe un identificador.";
  if (!VALID_ID.test(valor))
    return "Solo minúsculas sin tildes, números y guiones (por ejemplo: «nuestros-valores»).";
  if (otros.includes(valor))
    return "Ya hay otra sección con este identificador.";
  return null;
}

/** Turns a text into a valid id («Nuestros valores» → «nuestros-valores»). */
export const toId = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** A new id, readable and unique on the page: «texto», «texto-2»… */
export function newId(tipo: string, ocupados: string[]) {
  const usados = new Set(ocupados);
  if (!usados.has(tipo)) return tipo;
  let n = 2;
  while (usados.has(`${tipo}-${n}`)) n++;
  return `${tipo}-${n}`;
}

/**
 * A new section of a type, with the given id: a copy of `modelo` (one the site already uses, so it
 * looks as in the design and the text is changed on top) or, without a model, the basic one with its
 * example text.
 */
export function newSection(
  tipo: TipoSeccion,
  id: string,
  modelo?: Seccion,
): Seccion {
  if (modelo) return { ...structuredClone(modelo), id, visible: true };
  return {
    ...(initialValue(esquemaDe(tipo)) as object),
    ...secciones().examples[tipo],
    id,
    tipo,
    visible: true,
  } as Seccion;
}

/** Copy of a section, with another id. */
export const duplicateSection = (s: Seccion, id: string): Seccion => ({
  ...structuredClone(s),
  id,
});

/** Fields that are not visible parts of the section: identity, visibility and design */
const NO_PARTES = () => new Set(secciones().notParts);

/** Text an optional part comes with when the section did not have it. */
const VALOR_PARTE = () => secciones().partValues;

type Esquema = { type?: string; properties?: Record<string, unknown> };

export type Part = {
  campo: string;
  nombre: string;
  valor: unknown;
  /** Required: it is hidden, but not removed (the title of the List) */
  fija?: boolean;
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
const NO_VAN = () => secciones().notWithVariant;
export const notApplicable = (s: Seccion) =>
  NO_VAN()[`${s.tipo}:${variantOf(s)}`] ?? [];

/** Required parts that are hidden without being removed (the WhatsApp button of the Cover). */
const FIJAS = () => secciones().fixedParts;

export function optionalParts(
  tipo: TipoSeccion,
  variante?: string,
  /** Section of that type and variant: the missing parts are added with their content */
  ejemplo?: Seccion,
): Part[] {
  const esquema = esquemaDe(tipo) as {
    properties?: Record<string, Esquema>;
    required?: string[];
  };
  const requeridos = new Set(esquema.required ?? []);
  // Required ones that can be hidden, not removed
  const fijas: Part[] = (FIJAS()[tipo] ?? []).map((f) => ({
    campo: f.field,
    nombre: f.name,
    valor: "",
    fija: true,
  }));
  return fijas.concat(
    Object.entries(esquema.properties ?? {})
      .filter(
        ([k, sub]) =>
          !requeridos.has(k) &&
          !NO_PARTES().has(k) &&
          sub.type !== "boolean" &&
          !NO_VAN()[`${tipo}:${variante ?? DEFAULT_VARIANT()[tipo]}`]?.includes(
            k,
          ),
      )
      .map(([k, sub]) => ({
        campo: k,
        nombre: fieldLabel(k),
        // The button of the final Call to action is a WhatsApp one: it carries a message, not a destination
        valor:
          (ejemplo as Record<string, unknown> | undefined)?.[k] ??
          (k === "boton" && "mensaje" in ((sub as Esquema).properties ?? {})
            ? structuredClone(secciones().whatsappButton)
            : (VALOR_PARTE()[k] ?? initialValue(sub))),
      })),
  );
}

type EsquemaJson = {
  type?: string;
  properties?: Record<string, EsquemaJson>;
  required?: string[];
  items?: EsquemaJson;
};

/**
 * Optional parts of an element («items.1»: the title of a card, or the subtitle of each of its
 * checks in the Icon columns). They are texts: they are added with an example one or removed (they
 * are not hidden: the whole element is). `campo` is the path relative to the section.
 */
export function elementParts(s: Seccion, elemento: string): Part[] {
  let esquema = esquemaDe(s.tipo) as EsquemaJson | undefined;
  for (const k of elemento.split("."))
    esquema = /^\d+$/.test(k) ? esquema?.items : esquema?.properties?.[k];
  const out: Part[] = [];
  const recorrer = (
    sub: EsquemaJson | undefined,
    valor: unknown,
    ruta: string,
  ) => {
    if (!sub?.properties || !valor || typeof valor !== "object") return;
    const requeridos = new Set(sub.required ?? []);
    for (const [k, p] of Object.entries(sub.properties)) {
      const x = (valor as Record<string, unknown>)[k];
      if (
        p.type === "string" &&
        !requeridos.has(k) &&
        !NO_PARTES().has(k) &&
        k !== "destino"
      )
        out.push({
          campo: `${ruta}.${k}`,
          nombre: fieldLabel(k),
          valor: VALOR_PARTE()[k] ?? "Escribe aquí",
        });
      else if (p.type === "array" && Array.isArray(x))
        x.forEach((y, i) => recorrer(p.items, y, `${ruta}.${k}.${i}`));
    }
  };
  recorrer(esquema, getAt(s, elemento), elemento);
  return out;
}

/**
 * Element of a section a field belongs to (path relative to the section): an element of a list
 * («items.2.icono» → «items.2») or a part with fields («boton.destino» → «boton»). The fields of the
 * section itself («alineacion», «titulo») belong to no element.
 */
export function elementOf(ruta: string): string | null {
  const [a, b] = ruta.split(".");
  if (b === undefined) return null;
  return /^\d+$/.test(b) ? `${a}.${b}` : a;
}

/** Is the part hidden on the site? */
export const isHidden = (s: Seccion, campo: string) =>
  (s.ocultos ?? []).includes(campo);

/**
 * The section with another variant. What the new variant needs and the section does not have (the
 * photo of the card with a photo, the button of the other) is taken from `ejemplo`, a section of that variant.
 */
/** What each variant needs and takes from the example if the section does not have it. */
const COMPLETAR = () => secciones().completeOnVariant;

export function withVariant(
  s: Seccion,
  variante: string,
  ejemplo: Seccion,
): Seccion {
  const propio = secciones().variantField?.[s.tipo];
  const newSection = (
    propio
      ? propio.set(s, variante)
      : {
          ...s,
          variante:
            variante === DEFAULT_VARIANT()[s.tipo] ? undefined : variante,
        }
  ) as Record<string, unknown>;
  const e = ejemplo as Record<string, unknown>;
  for (const campo of COMPLETAR()[s.tipo] ?? [])
    if (newSection[campo] === undefined && e[campo] !== undefined)
      newSection[campo] = structuredClone(e[campo]);
  return newSection as Seccion;
}
