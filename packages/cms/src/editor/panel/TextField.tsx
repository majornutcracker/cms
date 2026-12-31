/** A text of the document in a field of the panel, with its counter and its error. */
import { TextField as Field } from "@majornutcracker/design-system-react";
import { config } from "../config.ts";
import { useEditor } from "../store.ts";
import { getAt } from "../paths.ts";
import { VariableChips } from "./VariableChips.tsx";

const editor = () => window.editor!;

export function TextField({
  docId,
  path,
  label,
  note,
  optional,
}: {
  docId: string;
  path: string;
  label: string;
  note?: string;
  /** Optional field: when empty, it is removed (instead of staying as an empty text, which is not valid) */
  optional?: boolean;
}) {
  const e = useEditor();
  const value = String(getAt(e.docs[docId], path) ?? "");
  const max = editor().limits(docId, path).maxLength;
  const error =
    e.errors[docId]
      ?.filter((x) => x.ruta === path)
      .map((x) => x.mensaje)
      .join(" · ") || null;
  return (
    <div>
      <Field
        size="sm"
        label={label}
        optional={optional}
        maxCount={max}
        help={note}
        error={error}
        value={value}
        onChange={(ev) =>
          editor().setValue(
            docId,
            path,
            optional && !ev.target.value ? undefined : ev.target.value,
          )
        }
      />
      {docId !== config().sharedInfo.docId && <VariableChips text={value} />}
    </div>
  );
}
