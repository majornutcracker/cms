/**
 * The panel's configuration: what the editor of @majornutcracker/cms needs to know about the site.
 * The panel (main.tsx) and the canvas (canvas/main.tsx) both use it. The labels are what the people
 * who edit see, in Spanish. What this site does not use (icons, photos, variants, promotion…) is left
 * out: it has a default.
 */
import type { EditorConfig, Page } from "@majornutcracker/cms/editor";
import { toJsonSchema } from "@majornutcracker/cms/schema";
import { DOCUMENTS, INITIAL, migrate } from "@site/content/documents.ts";
import {
  schemaOf,
  sectionSchema,
  WHATSAPP_MESSAGES,
  type General,
  type SectionType,
} from "@site/content/schema.ts";
import { valuesOf, VARIABLES } from "@site/content/variables.ts";
import favicon from "@site/../public/favicon.svg";
import { brand } from "./brand.tsx";
import { RegionSettings, WidgetSettings } from "./settings.tsx";

export const config: EditorConfig = {
  brand,
  // The drafts of the people who edit live under this prefix: never change it once in use
  storagePrefix: "example-cms:",
  timeZone: "UTC",
  documents: DOCUMENTS.map((d) => ({ ...d })),
  schemaOf,
  migrate,
  frames: [
    {
      id: "layout",
      name: "Encabezado y pie de página",
      route: "/_marco/cafe",
      brand: "cafe",
    },
  ],
  sharedInfo: {
    docId: "general",
    variables: VARIABLES,
    values: (doc) => valuesOf(doc as General | undefined),
  },
  whatsappMessages: {
    keys: WHATSAPP_MESSAGES,
    names: { general: "General" },
  },
  contacts: { "contacto:correo": "Escribir al correo" },
  sections: {
    names: { portada: "Portada", texto: "Texto", lista: "Lista" },
    jsonSchema: (type) => toJsonSchema(sectionSchema(type as SectionType)),
    gallery: [
      {
        group: "Secciones",
        entries: [
          {
            type: "portada",
            name: "Portada",
            description: "El título principal de la página, con un botón.",
          },
          {
            type: "texto",
            name: "Texto",
            description: "Un título y párrafos, listas o enlaces.",
          },
          {
            type: "lista",
            name: "Lista",
            description: "Un título y tarjetas con título y texto.",
          },
        ],
      },
    ],
    examples: {
      portada: {
        titulo: "Un título **destacado**",
        texto: "Una frase corta que presenta la página.",
        boton: { texto: "Ver más", destino: "/" },
      },
      texto: {
        titulo: "Un título",
        cuerpo: "Un párrafo de ejemplo.\n\n- Una lista\n- Con dos puntos",
      },
      lista: {
        titulo: "Un título",
        items: [
          { titulo: "Primero", texto: "Un texto corto." },
          { titulo: "Segundo", texto: "Otro texto corto." },
        ],
      },
    },
    partValues: {
      antetitulo: "Antetítulo",
      boton: { texto: "Ver más", destino: "/" },
    },
    models: { home: INITIAL.home as Page, about: INITIAL.about as Page },
  },
  widgets: {
    names: { menu: "Botón del menú" },
    // The menu is a list of buttons: they are added, moved and removed in the canvas
    lists: { menu: "menu" },
  },
  labels: {
    fields: {
      antetitulo: "Antetítulo",
      titulo: "Título",
      texto: "Texto",
      cuerpo: "Texto",
      boton: "Botón",
      items: "Tarjetas",
      nombre: "Nombre",
      menu: "Menú",
      pie: "Pie de página",
      derechos: "Derechos",
      telefono: "Teléfono",
      correo: "Correo",
    },
    items: { items: "Tarjeta", menu: "Botón" },
    settings: { destino: "Lleva a", ruta: "Lleva a" },
    changes: { ocultos: "Partes ocultas" },
  },
  modules: {
    seo: {
      docId: "seo",
      siteName: "Café de Ejemplo",
      favicon,
      shareImage: favicon,
    },
  },
  settings: { Region: RegionSettings, Widget: WidgetSettings },
  copy: {
    customMessageExample: "Por ejemplo: ¡Hola! Quiero reservar una mesa.",
    externalLinkExample: "example.com/carta",
    searchExamples: "«café de especialidad», «desayunos»…",
  },
};
