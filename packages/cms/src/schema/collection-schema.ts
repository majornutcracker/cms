/** The definition of a collection: its fields as a zod schema, its page and its names. */
import { z } from "zod";
import {
  ADDRESS,
  CARD_FIELDS,
  COLLECTION_ID,
  MAX_ADDRESS,
  type EntryContent,
} from "./collection.ts";
import { line } from "./fields.ts";
import { schemaMessages as m } from "./messages.ts";
import { VERSION_FIELD } from "./migrate.ts";
import { IMAGE_ID } from "./promotion.ts";

/** Longest body of an entry: around 8,000 words. */
const MAX_BODY = 50_000;

/** Entries on each page of the public list. */
const PAGE_SIZE = 12;

/** A date as YYYY-MM-DD that exists in the calendar. */
const day = () =>
  z.string().refine(
    (d) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
      const date = new Date(`${d}T00:00:00Z`);
      // February 30th is read as March 2nd, or as no date at all
      return !Number.isNaN(+date) && date.toISOString().startsWith(d);
    },
    { error: () => m().invalidDate },
  );

const side = () => z.number().int().min(1).max(6000);

/** The fields every entry has. */
const common = (version: number) => ({
  [VERSION_FIELD]: z.literal(version),
  titulo: line(120),
  direccion: z
    .string()
    .min(1, { error: () => m().required, abort: true })
    .max(MAX_ADDRESS, { error: () => m().maxCharacters(MAX_ADDRESS) })
    .regex(ADDRESS, { error: () => m().invalidAddress }),
  resumen: line(300),
  fecha: day(),
  portada: z
    .object({
      id: z.string().regex(IMAGE_ID),
      alt: line(160),
      ancho: side(),
      alto: side(),
    })
    .optional(),
  cuerpo: z
    .string()
    .max(MAX_BODY, { error: () => m().maxCharacters(MAX_BODY) })
    .trim()
    .min(1, { error: () => m().required })
    .meta({ maxCaracteres: MAX_BODY, markdown: true }),
});

/** The names of a collection in the panel. */
export interface CollectionNames {
  /** «Noticias»: its tab */
  plural: string;
  /** «noticia»: one of its entries, in lowercase */
  singular: string;
}

export interface CollectionOptions<Fields extends z.ZodRawShape> {
  /** Lowercase letters, digits and hyphens. It is stored with each entry: never change it once in use */
  id: string;
  /** The page of the site its entries hang from: `/noticias` → `/noticias/<direccion>` */
  route: string;
  names: CollectionNames;
  /** The site's own fields, besides the ones every entry has */
  fields?: Fields;
  /** Which of `fields` a list gets too; the others only come with the whole entry */
  card?: readonly (keyof Fields & string)[];
  /** Entries on each page of the public list. Default: 12 */
  pageSize?: number;
  /** Version of the structure of its entries. Raise it, with a step in `migrate`, when `fields` breaks the old ones */
  version?: number;
  /**
   * Brings an entry of an older version to `version` (see `createMigration`). The id it gets is the
   * collection's. For lists, the entry comes with an empty `cuerpo`
   */
  migrate?: (id: string, entry: unknown) => unknown;
}

/** A collection, as the API and the panel use it. */
export interface Collection<Entry = EntryContent> {
  id: string;
  route: string;
  names: CollectionNames;
  /** Validates an entry before it is published */
  schema: z.ZodType<Entry>;
  /** Every field a list gets */
  card: readonly string[];
  pageSize: number;
  version: number;
  migrate: (id: string, entry: unknown) => unknown;
}

/** The published content of an entry of a collection: `EntryOf<typeof news>`. */
export type EntryOf<C> = C extends Collection<infer Entry> ? Entry : never;

/**
 * Defines a collection. Its entries have the common fields (`titulo`, `direccion`, `resumen`, `fecha`,
 * `portada` and `cuerpo`) and the site's own.
 */
export function collection<Fields extends z.ZodRawShape = Record<never, never>>(
  options: CollectionOptions<Fields>,
): Collection<EntryContent & z.infer<z.ZodObject<Fields>>> {
  const { id, route, names, version = 1, pageSize = PAGE_SIZE } = options;
  const fields = options.fields ?? ({} as Fields);
  const own = common(version);
  // Mistakes of the site's code: better when it starts than in a request
  if (!COLLECTION_ID.test(id)) throw new Error(`Invalid collection id: ${id}`);
  if (!/^(\/[a-z0-9-]+)+$/.test(route))
    throw new Error(`Invalid route of the collection ${id}: ${route}`);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50)
    throw new Error(`pageSize of the collection ${id} must be 1 to 50`);
  // `id`, `version` and the dates of publication go next to the fields in the public API
  const taken = Object.keys(fields).find(
    (f) => f in own || ["id", "version", "publicadoEn"].includes(f),
  );
  if (taken)
    throw new Error(`The collection ${id} cannot define the field ${taken}`);
  return {
    id,
    route,
    names,
    schema: z.object({ ...own, ...fields }) as unknown as z.ZodType<
      EntryContent & z.infer<z.ZodObject<Fields>>
    >,
    card: [...CARD_FIELDS, ...(options.card ?? [])],
    pageSize,
    version,
    migrate: options.migrate ?? ((_id, entry) => entry),
  };
}
