/**
 * Bridge between the panel and its canvas. The canvas is a same-origin iframe (lienzo.html) that paints
 * the page with the site's code; being the same origin, it reads the panel's state directly from
 * `window.parent.editor`. The canvas has its own window, so the site works as in the browser:
 * responsive design, animations, menus.
 */
import type { Indicator as Indicador } from "../schema/promotion.ts";
import type { PreviewElement as ElementoVista } from "./config.ts";
import type { Limits } from "./limits.ts";
import type { Section as Seccion } from "./model.ts";

type TipoSeccion = string;

/** What is selected: a section (the page's document and its position) or the header or the footer. */
export type EditorSelection =
  /** A section and, if chosen, one of its elements (`items.2`, `boton`): the aside shows only its fields */
  | { docId: string; indice: number; elemento?: string }
  | { docId: string; region: "header" | "footer" }
  /** A widget of the header or the footer: `widget` is its field in the document (`menu.2`) */
  | { docId: string; widget: string; tipo: string }
  | null;

export type Bridge = {
  /** Documents with the unpublished changes (what gets painted) */
  documentos(): Record<string, unknown>;
  /** Page being edited */
  ruta(): string;
  /** Notifies every time the documents, the page or the selection change */
  suscribir(f: () => void): () => void;
  seleccion(): EditorSelection;
  seleccionar(s: EditorSelection): void;
  /** Moves the section `de` to position `a` */
  mover(docId: string, de: number, a: number): void;
  alternarVisible(docId: string, indice: number): void;
  duplicar(docId: string, indice: number): void;
  borrar(docId: string, indice: number): void;
  /** Adds a section from the catalog at position `indice` */
  agregar(
    docId: string,
    indice: number,
    tipo: TipoSeccion,
    variante?: string,
  ): void;
  /** Changes the id (the anchor) of a section and the references to it; returns the other documents that changed */
  renombrar(docId: string, indice: number, nuevo: string): string[];
  /** Example section of a type and variant (the gallery thumbnails, switching variant) */
  ejemplo(tipo: TipoSeccion, variante?: string): Seccion;
  /** Like `ejemplo`, with every optional part of the type (to add one back) */
  ejemploCompleto(tipo: TipoSeccion, variante?: string): Seccion;
  /** Value of a field (`secciones.2.titulo`) */
  valor(docId: string, ruta: string): unknown;
  /** Changes a text field */
  fijar(docId: string, ruta: string, valor: unknown): void;
  /** Elements of a list (`secciones.2.items`): move, duplicate and remove */
  moverItem(docId: string, lista: string, de: number, a: number): void;
  duplicarItem(docId: string, lista: string, indice: number): void;
  borrarItem(docId: string, lista: string, indice: number): void;
  /** How many elements a list accepts and how many characters a text */
  limites(docId: string, ruta: string): Limits;
  /** Fields to fix in a document, with their path */
  errores(docId: string): { ruta: string; mensaje: string }[];
  /** Field or section the canvas must show (when going to an error) */
  foco(): { docId: string; ruta: string; n: number } | null;
  /** Value of each shared-info variable («telefono» → «+51 …») */
  variables(): Record<string, string>;
  abrirInfoCompartida(): void;
  deshacer(): void;
  rehacer(): void;
  /** Viewing an earlier version (History): the canvas paints it as it was, without editing */
  soloLectura(): boolean;
  /** Are the header, the footer and the floating button shown? (Always, in «Encabezado y pie de página») */
  marcoVisible(): boolean;
  /** Avisos tab: the canvas shows the home page with the popup on top (or null outside of it) */
  promocionPrevia(): PromotionPreviewState | null;
  /** The preview popup was closed in the canvas */
  cerrarPromocionPrevia(): void;
};

/** The promotion preview: its elements (images as data:), its settings and the popup. */
export type PromotionPreviewState = {
  elementos: ElementoVista[];
  indicador: Indicador;
  automatico: boolean;
  abierta: boolean;
  /** The element it opens with (the one chosen in the panel) */
  inicial: number;
  /** Changes every time it is asked to open: starts again at `inicial` */
  vez: number;
  /**
   * As a visitor sees it (from the first one and moving on by itself, if enabled). Otherwise, still on
   * the chosen element, so it can be edited without the carousel moving to another one.
   */
  reproducir: boolean;
};

declare global {
  interface Window {
    editor?: Bridge;
  }
}
