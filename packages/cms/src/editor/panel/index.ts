/**
 * Pieces of the panel for a site's own settings (`settings` of the configuration): the side panel, the
 * fields and a read-only view of the editor's state. Fields write through their `path`; a site's settings
 * never change the state directly.
 */
import type { FieldError } from "../api.ts";
import type { EditorSelection } from "../bridge.ts";
import { useEditor as useEditorState } from "../store.ts";

export { ButtonEditor } from "./ButtonEditor.tsx";
export { CollapsibleCard } from "./Card.tsx";
export { SidePanel } from "./SidePanel.tsx";
export { TextField } from "./TextField.tsx";
export { showSharedInfo } from "../store.ts";

/** What a site's settings can read of the editor. */
export interface EditorView {
  /** Documents with the unpublished changes, by id */
  readonly docs: Readonly<Record<string, unknown>>;
  /** Fields to fix in each document, with their path */
  readonly errors: Readonly<Record<string, readonly FieldError[]>>;
  /** What is selected in the canvas */
  readonly selection: EditorSelection;
  /** Route of the page being edited */
  readonly route: string;
}

/** The editor's state, read-only; the component renders again when it changes. */
export const useEditor = (): EditorView => useEditorState();
