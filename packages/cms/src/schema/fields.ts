/**
 * Zod building blocks for a site's sections and documents. The field names inside the objects
 * (`texto`, `destino`, `ocultos`…) and the metadata the editor reads (`maxCaracteres`, `multilinea`)
 * are part of the stored data and of the editor's contract: they stay as they are.
 */
import { z } from "zod";
import { schemaMessages as m } from "./messages.ts";
import { plainText } from "./text.ts";

/** Longest raw text a limit of `max` visible characters accepts: room for marks and link targets. */
const hardCap = (max: number) => max * 4 + 500;

/** Longest destination: a custom WhatsApp message and its prefix fit well inside. */
const MAX_DESTINATION = 2048;

/** One line of text (accepts `**highlight**`). The maximum is counted without the marks. */
export const line = (max: number) =>
  z
    .string()
    // A hard cap on the raw text (marks and link targets included) before any check that scans it
    .max(hardCap(max), { abort: true, error: () => m().maxCharacters(max) })
    .trim()
    .min(1, { error: () => m().required })
    .refine((t) => plainText(t).length <= max, {
      error: () => m().maxCharacters(max),
    })
    .meta({ maxCaracteres: max });

/** Formatted body (limited Markdown, see text.ts): a text area in the editor. */
export const body = (max: number) =>
  line(max).meta({ maxCaracteres: max, multilinea: true });

/** Identifier: lowercase letters, digits and hyphens. */
export const key = z.string().regex(/^[a-z0-9-]+$/, { error: () => m().key });

/** Icon from the site's catalog, by its key. */
export const icon = key;

/** Photo from the site's catalog, by its key, with its alternative text. */
export const photo = z.object({ id: key, alt: line(160) });

/** What every section has: its id (unique in the page, also its anchor), whether it shows and which of its optional parts are hidden. */
export const sectionFields = {
  id: key,
  /** false: the section is kept but not shown on the site */
  visible: z.boolean(),
  /** Optional fields hidden on the site, which keep their content («antetitulo», «boton») */
  ocultos: z.array(z.string()).optional(),
};

/**
 * A WhatsApp button sends one of the site's shared messages (by name) or its own: «texto:» followed by
 * the message.
 */
export const CUSTOM_MESSAGE = "texto:";
export const MAX_CUSTOM_MESSAGE = 400;
export type CustomMessage = `texto:${string}`;
export const isCustomMessage = (message: string): message is CustomMessage =>
  message.startsWith(CUSTOM_MESSAGE);

/** What is wrong with a custom message (empty or too long), or null. */
export const customMessageProblem = (text: string) =>
  !text.trim()
    ? m().emptyCustomMessage
    : text.length > MAX_CUSTOM_MESSAGE
      ? m().maxCharacters(MAX_CUSTOM_MESSAGE)
      : null;

/** The WhatsApp message of a button: one of `messages` or a custom one. */
export function whatsappMessage<const M extends string>(
  messages: readonly M[],
) {
  return z.string().superRefine((value, ctx) => {
    if ((messages as readonly string[]).includes(value)) return;
    const problem = isCustomMessage(value)
      ? customMessageProblem(value.slice(CUSTOM_MESSAGE.length))
      : m().invalidMessage;
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }) as unknown as z.ZodType<M | CustomMessage, string>;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * Destination of a button: a page of the site (/path, or /path#section to scroll to one of its
 * sections), a section of the same page (#section), an external link (https://…), WhatsApp with one of
 * `whatsappMessages` (whatsapp:<name>) or a custom one (whatsapp:texto:…), or one of the site's
 * `contacts` (contacto:<name>).
 */
export function destination(options: {
  whatsappMessages: readonly string[];
  contacts: readonly string[];
}) {
  const whatsapp = [
    ...options.whatsappMessages.map(escape),
    `${escape(CUSTOM_MESSAGE)}[\\s\\S]*`,
  ].join("|");
  const kinds = [
    // A page of the site; never `//host`, which browsers read as another site
    "\\/(?!\\/)[\\w\\-/]*(#[\\w-]+)?",
    "#[\\w-]+",
    "https:\\/\\/[^\\s/]+\\.[^\\s]+",
    `whatsapp:(${whatsapp})`,
    ...(options.contacts.length
      ? [`contacto:(${options.contacts.map(escape).join("|")})`]
      : []),
  ];
  const prefix = `whatsapp:${CUSTOM_MESSAGE}`;
  return z
    .string()
    .max(MAX_DESTINATION, {
      abort: true,
      error: () => m().invalidDestination,
    })
    .regex(new RegExp(`^(${kinds.join("|")})$`), {
      error: () => m().invalidDestination,
    })
    .superRefine((d, ctx) => {
      if (!d.startsWith(prefix)) return;
      const problem = customMessageProblem(d.slice(prefix.length));
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    });
}

/** A button: its text and its destination. */
export const button = (destination: z.ZodType<string, string>) =>
  z.object({ texto: line(40), destino: destination });

/** JSON Schema of a schema (the editor builds its forms from it). */
export const toJsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { unrepresentable: "any" });
