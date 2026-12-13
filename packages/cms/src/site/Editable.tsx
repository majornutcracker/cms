/**
 * Texts that can be edited in the editor's canvas. On the site there is no editor: `<E>` paints its
 * children as they are, without adding anything to the HTML.
 */
import { useContext, type ReactNode } from "react";
import {
  EditBase,
  EditingContext,
  joinPath,
  type RegionName,
} from "./context.ts";

/**
 * A text of the content. `c` is its field, relative to the section (`titulo`, `items.0.texto`); with
 * `doc`, it is the path inside that document (`general`, for example). `block`: the text has
 * paragraphs.
 */
export function E({
  c,
  doc,
  block,
  children,
}: {
  c: string;
  doc?: string;
  block?: boolean;
  children: ReactNode;
}) {
  const editing = useContext(EditingContext);
  const base = useContext(EditBase);
  if (!editing || (!doc && !base)) return children;
  return (
    <editing.Text
      docId={doc ?? base!.docId}
      path={doc ? c : joinPath(base!.base, c)}
      block={block}
    >
      {children}
    </editing.Text>
  );
}

/**
 * The header or the footer: its texts belong to the layout document, the same on every page. The editor
 * selects it like a section (its lists of buttons are edited in the side panel).
 */
export function EditableRegion({
  docId,
  region,
  children,
}: {
  docId: string;
  region: RegionName;
  children: ReactNode;
}) {
  const editing = useContext(EditingContext);
  return (
    <EditBase.Provider value={{ docId, base: "" }}>
      {editing ? (
        <editing.Region docId={docId} region={region}>
          {children}
        </editing.Region>
      ) : (
        children
      )}
    </EditBase.Provider>
  );
}
