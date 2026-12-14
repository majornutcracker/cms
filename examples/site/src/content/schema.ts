/**
 * The zod schemas of the documents and of each section type. The editor's API validates a document
 * with them before publishing it, and the editor builds its forms from their JSON schema. The keys
 * (`secciones`, `titulo`, `destino`…) are the data contract of @majornutcracker/cms.
 */
import { z } from "zod";
import {
  body,
  button,
  destination as destinationOf,
  line,
  sectionFields,
} from "@majornutcracker/cms/schema";
import { SCHEMA_VERSION } from "./documents.ts";

/** WhatsApp messages of the shared information (`general.mensajes`). */
export const WHATSAPP_MESSAGES = ["general"] as const;

/** Destinations that use the shared information: `contacto:correo` opens an email. */
export const CONTACTS = ["correo"] as const;

/** Where a button can lead: a page, a section, an external link, WhatsApp or the email. */
export const destination = destinationOf({
  whatsappMessages: WHATSAPP_MESSAGES,
  contacts: CONTACTS,
});

const version = z.literal(SCHEMA_VERSION);

/* ── Sections ───────────────────────────────────────────────────────── */

/** The cover of a page: its title is the page's h1. */
export const hero = z.object({
  ...sectionFields,
  tipo: z.literal("portada"),
  antetitulo: line(40).optional(),
  titulo: line(80),
  texto: line(240),
  boton: button(destination).optional(),
});

/** A title and a formatted body (paragraphs, lists and links). */
export const text = z.object({
  ...sectionFields,
  tipo: z.literal("texto"),
  titulo: line(80),
  cuerpo: body(1500),
});

/** A title and a list of cards. */
export const list = z.object({
  ...sectionFields,
  tipo: z.literal("lista"),
  titulo: line(80),
  items: z
    .array(z.object({ titulo: line(60), texto: line(200) }))
    .min(1)
    .max(6),
});

export const section = z.discriminatedUnion("tipo", [hero, text, list]);
export type Section = z.infer<typeof section>;
export type SectionType = Section["tipo"];
export type SectionOf<T extends SectionType> = Extract<Section, { tipo: T }>;

/** The schema of one section type. */
export const sectionSchema = (type: SectionType) =>
  section.options.find((o) => o.shape.tipo.value === type)!;

/* ── Documents ──────────────────────────────────────────────────────── */

export const page = z.object({
  esquema: version,
  secciones: z.array(section).superRefine((sections, ctx) => {
    const seen = new Set<string>();
    sections.forEach((s, i) => {
      if (seen.has(s.id))
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: "Ya hay otra sección con este identificador en la página",
        });
      seen.add(s.id);
    });
  }),
});
export type Page = z.infer<typeof page>;

/** A button of the menu (the editor's navigation buttons keep their destination in `ruta`). */
const menuLink = z.object({ texto: line(30), ruta: destination });

export const layout = z.object({
  esquema: version,
  nombre: line(40),
  menu: z.array(menuLink).min(1).max(5),
  pie: z.object({ texto: line(200), derechos: line(120) }),
});
export type Layout = z.infer<typeof layout>;

export const general = z.object({
  esquema: version,
  contacto: z.object({
    /** As it is shown */
    telefono: line(30),
    /** With the country code, digits only */
    whatsapp: z.string().regex(/^\d{8,15}$/),
    correo: z.email(),
  }),
  mensajes: z.object({ general: line(400) }),
});
export type General = z.infer<typeof general>;

/** The SEO document, in the shape the editor's SEO tab reads. */
export const seo = z.object({
  esquema: version,
  sitio: z.object({
    url: z.url({ protocol: /^https$/, hostname: z.regexes.domain }),
  }),
  noEncontrada: z.object({ titulo: line(60) }),
  paginas: z
    .array(
      z.object({
        ruta: z.string().regex(/^\/[\w\-/]*$/),
        nombre: line(40).optional(),
        titulo: line(60),
        descripcion: line(160),
      }),
    )
    .min(1),
});
export type Seo = z.infer<typeof seo>;

/** The schema of a document, by its id. */
export function schemaOf(id: string): z.ZodType {
  if (id === "general") return general;
  if (id === "layout") return layout;
  if (id === "seo") return seo;
  return page;
}
