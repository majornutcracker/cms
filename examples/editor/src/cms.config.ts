/**
 * The panel's configuration: what the editor of @majornutcracker/cms needs to know about the site.
 * The panel (main.tsx) and the canvas (canvas/main.tsx) both use it. The labels are what the people
 * who edit see, in Spanish.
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

/** Section fields that are not parts the editor offers to show or hide. */
const NOT_PARTS = ["id", "tipo", "visible", "ocultos"];

export const config: EditorConfig = {
  brand,
  // The drafts of the people who edit live under this prefix: never change it once in use
  storagePrefix: "example-cms:",
  locale: "es",
  timeZone: "UTC",
  documents: DOCUMENTS.map((d) => ({ ...d })),
  schemaOf,
  migrate,
  homeDocument: "home",
  frames: [
    {
      id: "layout",
      name: "Encabezado y pie de página",
      route: "/_marco/cafe",
      brand: "cafe",
    },
  ],
  notDestinations: [],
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
  anchorReferences: [],
  sections: {
    names: { portada: "Portada", texto: "Texto", lista: "Lista" },
    jsonSchema: (type) => toJsonSchema(sectionSchema(type as SectionType)),
    basic: ["portada", "texto", "lista"],
    fixedOnPage: [],
    defaultVariant: {},
    variants: {},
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
    // Required by the editor; no section of this site has a WhatsApp button field (`mensaje`)
    whatsappButton: { texto: "Escríbenos", mensaje: "general" },
    notParts: NOT_PARTS,
    notWithVariant: {},
    fixedParts: {},
    completeOnVariant: {},
    models: { home: INITIAL.home as Page, about: INITIAL.about as Page },
    hiddenKeys: NOT_PARTS,
    withAlignment: [],
    columns: {},
    photoSide: {},
    itemWidth: [],
    ownSettingsOnly: [],
  },
  widgets: {
    names: { menu: "Botón del menú" },
    // The menu is a list of buttons: they are added, moved and removed in the canvas
    lists: { menu: "menu" },
    newInList: () => ({ texto: "Nuevo enlace", ruta: "/" }),
    footerTypes: [],
    hosts: {},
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
    parents: {},
    options: {},
    changes: { ocultos: "Partes ocultas" },
  },
  // This site has no icons nor photos to choose: empty catalogs
  icons: { files: {}, catalog: [], fromSite: (key) => key },
  photos: { keys: [], src: () => "", fits: () => false },
  modules: {
    seo: {
      docId: "seo",
      siteName: "Café de Ejemplo",
      favicon,
      shareImage: favicon,
    },
  },
  settings: { Region: RegionSettings, Widget: WidgetSettings, sections: {} },
  copy: {
    customMessageExample: "Por ejemplo: ¡Hola! Quiero reservar una mesa.",
    externalLinkExample: "example.com/carta",
    searchExamples: "«café de especialidad», «desayunos»…",
    timeZoneName: "UTC",
  },
};
