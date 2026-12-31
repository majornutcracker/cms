/**
 * The editor's configuration: everything that belongs to a site and not to the editor. The client app
 * builds one `EditorConfig` and registers it with `configureEditor` before the panel or the canvas
 * starts; the editor's modules read it with `config()`.
 *
 * Field names of the documents (`secciones`, `titulo`, `destino`…) are the stored data contract and stay
 * as they are. The texts here are the ones the people who edit see, in the site's language.
 */
import type { ComponentType, ReactNode } from "react";
import type { z } from "zod";
import type {
  Indicator,
  PromotionImage,
  PromotionText,
} from "../schema/promotion.ts";
import type { PromotionSchemas } from "../schema/promotion-schema.ts";
import type { Page, Section } from "./model.ts";

/** Kinds of documents the editor knows. */
export type DocumentKind = "general" | "layout" | "pagina" | "legal" | "seo";

/** A content document of the site. */
export interface EditorDocument {
  id: string;
  /** Name in the editor */
  name: string;
  kind: DocumentKind;
  /** Page of the site where it is seen */
  route: string;
}

/**
 * A page of the editor (not of the site) to edit the header and the footer of a brand: it looks like
 * the site, with a placeholder where the content goes.
 */
export interface FrameDefinition {
  /** The layout document it edits */
  id: string;
  name: string;
  /** Route of the frame in the canvas: `/_marco/<brand>` */
  route: string;
  brand: string;
}

/** An entry of the «Agregar sección» gallery: a type and, if it has one, its variant. */
export interface GalleryEntry {
  type: string;
  variant?: string;
  name: string;
  description: string;
}

/** A JSON schema, as zod writes it (`toJsonSchema`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JsonSchema = any;

/** The section types of the site and how the editor treats each one. */
export interface SectionsConfig {
  /** Name of each type */
  names: Record<string, string>;
  /** JSON schema of a type (its optional parts, the initial value of a new one) */
  jsonSchema: (type: string) => JsonSchema;
  /** Basic types: a new one comes with its example text. Default: the types in `examples` */
  basic?: readonly string[];
  /** Special types, fixed on their page: not created, duplicated or deleted (they can move and hide) */
  fixedOnPage?: readonly string[];
  /** Variant of a section without the `variante` field */
  defaultVariant?: Record<string, string>;
  /** Variants of each type, to choose in the settings */
  variants?: Record<string, { value: string; name: string }[]>;
  /**
   * A type whose variant is not the `variante` field: how to read it and how to set it. Without it,
   * the variant is `variante` (absent when it is the default one).
   */
  variantField?: Record<
    string,
    {
      get: (section: Section) => string;
      set: (section: Section, variant: string) => Section;
    }
  >;
  /** The «Agregar sección» gallery, by groups */
  gallery: { group: string; entries: GalleryEntry[] }[];
  /** Example content of each basic type */
  examples?: Record<string, object>;
  /** Content an optional part comes with when the section did not have it */
  partValues?: Record<string, unknown>;
  /** The example of a WhatsApp button (`mensaje` instead of `destino`). Default: the first shared message */
  whatsappButton?: unknown;
  /** Fields that are not visible parts of a section. Default: its identity, visibility and variant */
  notParts?: readonly string[];
  /** Fields that do not go with a variant (`"type:variant"`): kept in the document, not offered */
  notWithVariant?: Record<string, string[]>;
  /** Required parts that can be hidden but not removed, with their name */
  fixedParts?: Record<string, { field: string; name: string }[]>;
  /** What each variant needs and takes from an example if the section does not have it */
  completeOnVariant?: Record<string, string[]>;
  /** The repository's copy of the pages: models for new sections when the site no longer has one */
  models?: Record<string, Page>;
  /** Keys the settings never show. Default: identity and visibility */
  hiddenKeys?: readonly string[];
  /** Types with an alignment (`alineacion`: left, without the field, or centered) */
  withAlignment?: readonly string[];
  /** Types that choose their number of columns on a computer: the options and the default one */
  columns?: Record<string, { options: number[]; default?: number }>;
  /** Types that choose which side goes on the left on a computer (`orden`), with the default side */
  photoSide?: Record<string, "contenido" | "foto">;
  /** Types whose cards can span more than one column (`items.N.ancho`) */
  itemWidth?: readonly string[];
  /** Types without the generic settings nor list of elements: only their own (`settings.sections`) */
  ownSettingsOnly?: readonly string[];
}

/** Widgets of the header and the footer (the ribbon, each menu button…). */
export interface WidgetsConfig {
  /** Name of each type of widget */
  names?: Record<string, string>;
  /** Lists of buttons where widgets are added, moved and removed: list → type of its widgets */
  lists?: Record<string, string>;
  /** A new button for a list, with example text */
  newInList?: (list: string, docs: Record<string, unknown>) => unknown;
  /** Types of widget that live in the footer (the others, in the header) */
  footerTypes?: readonly string[];
  /** Widgets of the shared information document: the layout they are painted in, by type */
  hosts?: Record<string, string>;
}

/** Labels of the documents' fields, in the editor. */
export interface LabelsConfig {
  /** Name of each field */
  fields?: Record<string, string>;
  /** Name of one element of each list, in singular (`items` → «Elemento») */
  items?: Record<string, string>;
  /** Name of a setting by its last key (`destino` → «Lleva a») */
  settings?: Record<string, string>;
  /** Name of a field that holds an element with fields (`whatsapp` → «Botón de WhatsApp») */
  parents?: Record<string, string>;
  /** Name of a yes/no setting by its key (`icono` → «Ícono de WhatsApp en el botón») */
  options?: Record<string, string>;
  /** Name of the keys that are not texts, in the list of changes of a version */
  changes?: Record<string, string>;
}

/** A variable of the shared information («{telefono}»). */
export interface VariableDefinition {
  key: string;
  name: string;
  /** Field of the shared information where it is edited (without it, it is computed) */
  field?: string;
  /** A computed variable: the fields it is made of, edited together (`legal.name`, `legal.address`) */
  fields?: readonly string[];
  help: string;
}

/** The site's icons. */
export interface IconsConfig {
  /** Every icon file of the site, by key: its URL */
  files: Record<string, string>;
  /** Icons offered to choose, one per drawing, with their name and group */
  catalog: { key: string; name: string; group: string }[];
  /** The catalog icon that stands for a key of the site (the same one, if it is in the catalog) */
  fromSite: (key: string) => string;
}

/** The site's photos: they are chosen, not uploaded. */
export interface PhotosConfig {
  keys: readonly string[];
  /** URL of a photo */
  src: (key: string) => string;
  /** Does the photo fit the section type? (a cover needs its framing, for example) */
  fits: (sectionType: string, key: string) => boolean;
}

/** The «Avisos» tab: the site's popup. */
export interface PromotionModule {
  /** The site's schemas (`createPromotionSchemas` with its destinations) */
  schemas: PromotionSchemas;
}

/** The «SEO» tab. */
export interface SeoModule {
  /** The SEO document: `paginas` with `ruta`, `titulo`, `descripcion` and `nombre` of each route */
  docId: string;
  /** Name of the site in the search result preview */
  siteName: string;
  /** Icon of the site in the search result preview */
  favicon: string;
  /** Image of the site when a link is shared */
  shareImage: string;
}

/** The guide of the panel (/tutorial). */
export interface TutorialContent {
  /** The guide, in Markdown (see tutorial/guide.ts) */
  guide: string;
  /** Video and poster of each topic, by topic id */
  videos: Record<string, string>;
  posters: Record<string, string>;
  /** The most common tasks, at the start of the guide (topic ids) */
  highlights: readonly { id: string; text: string }[];
  /** Example searches */
  suggestions: readonly string[];
}

/** Parts of the panel that a site may leave out. */
export interface EditorModules {
  promotion?: PromotionModule;
  seo?: SeoModule;
  /** The guide, loaded only when it opens */
  tutorial?: () => Promise<TutorialContent>;
}

/** Settings of the side panel that belong to the site. */
export interface SettingsConfig {
  /** The header or the footer of a layout document */
  Region?: ComponentType<{ docId: string; region: "header" | "footer" }>;
  /** A widget of the header or the footer */
  Widget?: ComponentType<{ docId: string; widget: string; type: string }>;
  /** Settings of a section type of its own (the prices of a package, the date of a legal page) */
  sections?: Record<string, ComponentType<{ docId: string; index: number }>>;
}

/** Texts of the editor with an example of the site. */
export interface EditorCopy {
  /** Placeholder of a custom WhatsApp message */
  customMessageExample?: string;
  /** Example of an external link, without https:// */
  externalLinkExample?: string;
  /** Searches that bring people to the site, as an example in the SEO tab («…», «…»). Default: none */
  searchExamples?: string;
  /** Name of the time zone for people. Default: its city (`America/Lima` → «Lima») */
  timeZoneName?: string;
}

/**
 * What a site says about itself. Only the first group is required: the rest has a default, which leaves
 * out what the site does not use.
 */
export interface EditorConfig {
  /** The organization: its logo in the bar (its height comes in `className`) and its name in the guide's title */
  brand: {
    name: string;
    Logo: ComponentType<{ className?: string }>;
    /** The logo for the dark theme. Without it, `Logo` goes on a white plate */
    LogoDark?: ComponentType<{ className?: string }>;
  };
  /** Prefix of the editor's keys in localStorage (drafts and preferences): never change it */
  storagePrefix: string;
  /** Locale of dates and numbers. Default `es`, the language of the panel */
  locale?: string;
  /** The site's time zone (`America/Lima`) */
  timeZone: string;
  documents: EditorDocument[];
  /** Validates a document as the API does when publishing */
  schemaOf: (id: string) => z.ZodType;
  /** Brings a document of an older schema to the current one (drafts, history) */
  migrate: (id: string, doc: unknown) => unknown;
  /** The page the panel opens. Default: the first one of `documents` */
  homeDocument?: string;
  /** URL of the canvas page (the HTML entry that calls `startCanvas`); `/lienzo.html` by default */
  canvasUrl?: string;
  /** Pages of the panel for the header and the footer of each brand */
  frames?: FrameDefinition[];
  /** Pages a button cannot lead to (the 404) */
  notDestinations?: readonly string[];
  /** «Información compartida»: its document, its variables and their values */
  sharedInfo?: {
    docId: string;
    variables: readonly VariableDefinition[];
    values: (doc: unknown) => Record<string, string>;
  };
  /** The shared WhatsApp messages (keys of `mensajes` in the shared information) and their names */
  whatsappMessages?: { keys: readonly string[]; names: Record<string, string> };
  /** Destinations that use the shared information (`contacto:correo`) and what each one does */
  contacts?: Record<string, string>;
  /**
   * References to a section's anchor kept in another document (a navigation that stores the anchor of
   * each section of a page): renaming the section updates them too.
   */
  anchorReferences?: { docId: string; page: string; key: string }[];
  sections: SectionsConfig;
  widgets?: WidgetsConfig;
  labels?: LabelsConfig;
  icons?: IconsConfig;
  photos?: PhotosConfig;
  modules?: EditorModules;
  settings?: SettingsConfig;
  copy?: EditorCopy;
}

/** A promotion element ready to paint: images with their URL instead of their id. */
export type PreviewElement =
  (Omit<PromotionImage, "id"> & { src: string }) | PromotionText;

/** What the canvas (the iframe that paints the site) needs from the site's code. */
export interface CanvasConfig {
  /** A router of the site at `route` (a MemoryRouter): the page and the promotion preview go inside */
  Router: ComponentType<{ route: string; children: ReactNode }>;
  /** The site's routes */
  Routes: ComponentType;
  /** Paints the pages with the editor's documents (`pinDocuments` of the site's store) */
  pinDocuments: (docs: Record<string, unknown>) => void;
  /** A frame page (header and footer of a brand), inside the router. Required with `frames` */
  Frame?: ComponentType<{ route: string }>;
  /** A section alone, as on its page (the gallery's thumbnails), with its own router */
  SectionPreview: ComponentType<{ section: Section }>;
  /** A page without sections: the notice with «Agregar sección» */
  Empty: ComponentType<{ docId: string; onAdd: () => void }>;
  /** The promotion popup as the site paints it. Required with the promotion module */
  PromotionDialog?: ComponentType<{
    open: boolean;
    initial: number;
    indicator: Indicator;
    automatic: boolean;
    onClose: () => void;
    elements: PreviewElement[];
  }>;
}

/** The configuration with its defaults filled in: what the editor reads. */
export type ResolvedEditorConfig = Required<
  Omit<EditorConfig, "sections" | "widgets" | "labels" | "settings" | "copy">
> & {
  sections: Required<Omit<SectionsConfig, "variantField">> &
    Pick<SectionsConfig, "variantField">;
  widgets: Required<WidgetsConfig>;
  labels: Required<LabelsConfig>;
  settings: Required<SettingsConfig>;
  copy: Required<EditorCopy>;
};

/** Identity and visibility of a section: never a part to hide nor a setting. */
const IDENTITY = ["id", "tipo", "visible", "ocultos"];

const nothing = () => null;

/** Fills in what the site left out. */
export function resolveConfig(c: EditorConfig): ResolvedEditorConfig {
  const messages = c.whatsappMessages ?? { keys: [], names: {} };
  return {
    ...c,
    locale: c.locale ?? "es",
    homeDocument:
      c.homeDocument ??
      c.documents.find((d) => d.kind === "pagina")?.id ??
      c.documents[0]?.id ??
      "",
    canvasUrl: c.canvasUrl ?? "/lienzo.html",
    frames: c.frames ?? [],
    notDestinations: c.notDestinations ?? [],
    // Without a document, the panel does not offer «Información compartida»
    sharedInfo: c.sharedInfo ?? {
      docId: "",
      variables: [],
      values: () => ({}),
    },
    whatsappMessages: messages,
    contacts: c.contacts ?? {},
    anchorReferences: c.anchorReferences ?? [],
    icons: c.icons ?? { files: {}, catalog: [], fromSite: (key) => key },
    photos: c.photos ?? { keys: [], src: () => "", fits: () => false },
    modules: c.modules ?? {},
    sections: {
      basic: Object.keys(c.sections.examples ?? {}),
      fixedOnPage: [],
      defaultVariant: {},
      variants: {},
      examples: {},
      partValues: {},
      whatsappButton: {
        texto: "Escríbenos",
        mensaje: messages.keys[0] ?? "general",
      },
      notParts: [...IDENTITY, "variante"],
      notWithVariant: {},
      fixedParts: {},
      completeOnVariant: {},
      models: {},
      hiddenKeys: IDENTITY,
      withAlignment: [],
      columns: {},
      photoSide: {},
      itemWidth: [],
      ownSettingsOnly: [],
      ...given(c.sections),
    },
    widgets: {
      names: {},
      lists: {},
      newInList: () => ({ texto: "Nuevo enlace", ruta: "/" }),
      footerTypes: [],
      hosts: {},
      ...given(c.widgets),
    },
    labels: {
      fields: {},
      items: {},
      settings: {},
      parents: {},
      options: {},
      changes: {},
      ...given(c.labels),
    },
    settings: {
      Region: nothing,
      Widget: nothing,
      sections: {},
      ...given(c.settings),
    },
    copy: {
      customMessageExample: "Por ejemplo: ¡Hola! Quiero más información.",
      externalLinkExample: "ejemplo.com/pagina",
      searchExamples: "",
      timeZoneName: c.timeZone.split("/").at(-1)!.replaceAll("_", " "),
      ...given(c.copy),
    },
  };
}

/** Only the fields with a value: an explicit `undefined` also takes the default. */
function given<T extends object>(o: T | undefined) {
  return Object.fromEntries(
    Object.entries(o ?? {}).filter(([, v]) => v !== undefined),
  ) as { [K in keyof T]: Exclude<T[K], undefined> };
}

let current: ResolvedEditorConfig | null = null;

/** Registers the site's configuration. Call it before the panel or the canvas starts. */
export function configureEditor(c: EditorConfig) {
  current = resolveConfig(c);
}

/** The site's configuration, with its defaults. */
export function config(): ResolvedEditorConfig {
  if (!current) throw new Error("configureEditor() was not called");
  return current;
}
