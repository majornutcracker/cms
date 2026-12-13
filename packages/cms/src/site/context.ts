/**
 * What a site uses to be editable in the editor's canvas. On the site there is no editor: none of these
 * hooks adds anything to the HTML, and the contexts keep their defaults.
 */
import {
  createContext,
  useContext,
  type ComponentType,
  type ReactNode,
} from "react";
import type { Section } from "./types.ts";

/** The header or the footer of the site. */
export type RegionName = "header" | "footer";

/** The components the editor wraps the site with (see `EditingContext`). */
export interface EditingHooks {
  /** Wraps each section of a page to select, move or hide it, and also shows the hidden ones */
  Wrapper: ComponentType<{
    docId: string;
    section: Section;
    index: number;
    children: ReactNode;
  }>;
  /** The header or the footer: selected like a section, its buttons are edited in the side panel */
  Region: ComponentType<{
    docId: string;
    region: RegionName;
    children: ReactNode;
  }>;
  /** A page with no sections: the notice with «Agregar sección» */
  Empty: ComponentType<{ docId: string }>;
  /** Text edited in place: `path` is the field inside the document (`secciones.2.titulo`) */
  Text: ComponentType<{
    docId: string;
    path: string;
    block?: boolean;
    children: ReactNode;
  }>;
}

/**
 * The editor's hooks. The canvas provides them; on the site there is no provider and every page is
 * painted as always.
 */
export const EditingContext = createContext<EditingHooks | null>(null);

/** Document and path of the content being painted: the section inside its page, or a whole layout. */
export const EditBase = createContext<{ docId: string; base: string } | null>(
  null,
);

/** Joins the base path with a field: («secciones.2», «titulo») → «secciones.2.titulo». */
export const joinPath = (base: string, field: string) =>
  base ? `${base}.${field}` : field;

/**
 * Are the header, the footer and the floating buttons painted? On the site, always. The editor can hide
 * them to show only the page being edited (it only changes the view).
 */
export const FrameContext = createContext(true);

/** Can the promotion popup open? On the site, yes; in the editor's canvas, no. */
export const PromotionContext = createContext(true);

/**
 * Attributes of a widget of the header or the footer (a ribbon, a menu button, a legal link, the
 * contact): the editor selects it on its own and edits it in the side panel. `path` is its field in the
 * layout document (or in `doc`, if it belongs to another one). On the site it adds nothing.
 */
export function useWidget() {
  const editing = useContext(EditingContext);
  const base = useContext(EditBase);
  return (path: string, type: string, doc?: string) => {
    const docId = doc ?? base?.docId;
    return editing && docId
      ? { "data-ed-widget": `${docId}|${path}`, "data-ed-tipo": type }
      : {};
  };
}

/**
 * Attributes of an element of a list, to move, duplicate or remove it in the editor:
 * `<li {...item("items", i)}>`. On the site it adds nothing.
 */
export function useItems() {
  const editing = useContext(EditingContext);
  const base = useContext(EditBase);
  return (list: string, index: number) =>
    editing && base
      ? {
          "data-ed-lista": `${base.docId}|${joinPath(base.base, list)}`,
          "data-ed-indice": index,
        }
      : {};
}
