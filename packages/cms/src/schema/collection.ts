/**
 * Collections: many entries with the same fields, each one with its own page (news, a blog, events…).
 * A site declares as many as it wants, with its own fields; the package knows nothing about what they
 * are. This module has no zod, so that the site can use it; the definition is in collection-schema.ts.
 *
 * The keys of an entry (`titulo`, `direccion`, `cuerpo`…) are the stored data: they stay as they are.
 */
import { plainText } from "./text.ts";

/** Valid collection ids: lowercase letters, digits and hyphens. */
export const COLLECTION_ID = /^[a-z0-9-]{1,40}$/;

/** Id of an entry: random, it never changes (its address can). */
export const ENTRY_ID = /^[a-f0-9]{32}$/;

/** Longest address of an entry. */
export const MAX_ADDRESS = 80;

/** Address of an entry, the last part of its URL: words in lowercase joined with hyphens. */
export const ADDRESS = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The cover of an entry: an uploaded image, with its alternative text and its size. */
export type Cover = { id: string; alt: string; ancho: number; alto: number };

/** What every entry has, whatever its collection. */
export type EntryContent = {
  /** Version of the structure it was written with (see `createMigration`) */
  esquema: number;
  titulo: string;
  /** Its address inside the collection: `/noticias/<direccion>` */
  direccion: string;
  resumen: string;
  /** The date readers see, YYYY-MM-DD. Lists go from the newest to the oldest */
  fecha: string;
  portada?: Cover;
  /** Markdown (see markdown.ts) */
  cuerpo: string;
};

/** What a list shows of an entry, besides the collection's own `card` fields. */
export const CARD_FIELDS = [
  "titulo",
  "direccion",
  "resumen",
  "fecha",
  "portada",
] as const satisfies (keyof EntryContent)[];

/**
 * An address made from a title: «¡Abrimos en Año Nuevo!» → `abrimos-en-ano-nuevo`. Empty if the title has no
 * letters or digits of the Latin alphabet.
 */
export function addressFrom(title: string) {
  const address = plainText(title)
    .normalize("NFD")
    // The marks NFD splits from their letter: á → a, ñ → n
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (address.length <= MAX_ADDRESS) return address;
  // Cut between words, unless the first one is already too long
  const cut = address.lastIndexOf("-", MAX_ADDRESS);
  return address.slice(0, cut > 0 ? cut : MAX_ADDRESS);
}
