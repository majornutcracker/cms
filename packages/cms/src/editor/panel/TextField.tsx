/** A text of the document in a field of the panel, with its counter and its error. */
import { useId } from "react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import { useEditor } from "../store.ts";
import { getAt } from "../paths.ts";
import { VariableChips } from "./VariableChips.tsx";

const entry =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";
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
  const id = useId();
  const value = String(getAt(e.docs[docId], path) ?? "");
  const max = editor().limits(docId, path).maxLength;
  const error =
    e.errors[docId]
      ?.filter((x) => x.ruta === path)
      .map((x) => x.mensaje)
      .join(" · ") || null;
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 flex justify-between text-sm font-medium"
      >
        <span>{label}</span>
        {max && (
          <span
            className={cn(
              "text-xs font-normal",
              value.length > max ? "text-panel-error" : "text-panel-gray",
            )}
          >
            {value.length} / {max}
          </span>
        )}
      </label>
      <input
        id={id}
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={(ev) =>
          editor().setValue(
            docId,
            path,
            optional && !ev.target.value ? undefined : ev.target.value,
          )
        }
        className={entry}
      />
      {docId !== config().sharedInfo.docId && <VariableChips text={value} />}
      {note && <p className="mt-1 text-xs text-panel-gray">{note}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs text-panel-error">
          {error}
        </p>
      )}
    </div>
  );
}
