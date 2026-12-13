/**
 * Bridge between the panel and its canvas. The canvas is a same-origin iframe (lienzo.html) that paints
 * the page with the site's code; being the same origin, it reads the panel's state directly from
 * `window.parent.editor`. The canvas has its own window, so the site works as in the browser:
 * responsive design, animations, menus.
 */
import type { Indicator } from "../schema/promotion.ts";
import type { PreviewElement } from "./config.ts";
import type { Limits } from "./limits.ts";
import type { Section } from "./model.ts";

type SectionType = string;

/** What is selected: a section (the page's document and its position) or the header or the footer. */
export type EditorSelection =
  /** A section and, if chosen, one of its elements (`items.2`, `boton`): the aside shows only its fields */
  | { docId: string; index: number; element?: string }
  | { docId: string; region: "header" | "footer" }
  /** A widget of the header or the footer: `widget` is its field in the document (`menu.2`) */
  | { docId: string; widget: string; type: string }
  | null;

export type Bridge = {
  /** Documents with the unpublished changes (what gets painted) */
  documents(): Record<string, unknown>;
  /** Page being edited */
  route(): string;
  /** Notifies every time the documents, the page or the selection change */
  subscribe(f: () => void): () => void;
  selection(): EditorSelection;
  select(s: EditorSelection): void;
  /** Moves the section `from` to position `to` */
  move(docId: string, from: number, to: number): void;
  toggleVisible(docId: string, index: number): void;
  duplicate(docId: string, index: number): void;
  remove(docId: string, index: number): void;
  /** Adds a section from the catalog at position `index` */
  add(docId: string, index: number, type: SectionType, variant?: string): void;
  /** Changes the id (the anchor) of a section and the references to it; returns the other documents that changed */
  rename(docId: string, index: number, nextId: string): string[];
  /** Example section of a type and variant (the gallery thumbnails, switching variant) */
  example(type: SectionType, variant?: string): Section;
  /** Like `example`, with every optional part of the type (to add one back) */
  fullExample(type: SectionType, variant?: string): Section;
  /** Value of a field (`secciones.2.titulo`) */
  value(docId: string, path: string): unknown;
  /** Changes a text field */
  setValue(docId: string, path: string, value: unknown): void;
  /** Elements of a list (`secciones.2.items`): move, duplicate and remove */
  moveItem(docId: string, list: string, from: number, to: number): void;
  duplicateItem(docId: string, list: string, index: number): void;
  removeItem(docId: string, list: string, index: number): void;
  /** How many elements a list accepts and how many characters a text */
  limits(docId: string, path: string): Limits;
  /** Fields to fix in a document, with their path */
  errors(docId: string): { ruta: string; mensaje: string }[];
  /** Field or section the canvas must show (when going to an error) */
  focus(): { docId: string; path: string; n: number } | null;
  /** Value of each shared-info variable («telefono» → «+51 …») */
  variables(): Record<string, string>;
  openSharedInfo(): void;
  undo(): void;
  redo(): void;
  /** Viewing an earlier version (History): the canvas paints it as it was, without editing */
  readOnly(): boolean;
  /** Are the header, the footer and the floating button shown? (Always, in «Encabezado y pie de página») */
  frameVisible(): boolean;
  /** Avisos tab: the canvas shows the home page with the popup on top (or null outside of it) */
  promotionPreview(): PromotionPreviewState | null;
  /** The preview popup was closed in the canvas */
  closePromotionPreview(): void;
};

/** The promotion preview: its elements (images as data:), its settings and the popup. */
export type PromotionPreviewState = {
  elements: PreviewElement[];
  indicator: Indicator;
  automatic: boolean;
  open: boolean;
  /** The element it opens with (the one chosen in the panel) */
  initial: number;
  /** Changes every time it is asked to open: starts again at `initial` */
  openCount: number;
  /**
   * As a visitor sees it (from the first one and moving on by itself, if enabled). Otherwise, still on
   * the chosen element, so it can be edited without the carousel moving to another one.
   */
  play: boolean;
};

declare global {
  interface Window {
    editor?: Bridge;
  }
}
