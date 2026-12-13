/** A text of the document in a field of the panel, with its counter and its error. */
import { useId } from "react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import { useEditor } from "../store.ts";
import { getAt } from "../paths.ts";
import { VariableChips } from "./VariableChips.tsx";

const entrada =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";
const editor = () => window.editor!;

export function TextField({
  docId,
  ruta,
  etiqueta,
  nota,
  opcional,
}: {
  docId: string;
  ruta: string;
  etiqueta: string;
  nota?: string;
  /** Optional field: when empty, it is removed (instead of staying as an empty text, which is not valid) */
  opcional?: boolean;
}) {
  const e = useEditor();
  const id = useId();
  const valor = String(getAt(e.docs[docId], ruta) ?? "");
  const max = editor().limites(docId, ruta).largo;
  const error =
    e.errores[docId]
      ?.filter((x) => x.ruta === ruta)
      .map((x) => x.mensaje)
      .join(" · ") || null;
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 flex justify-between text-sm font-medium"
      >
        <span>{etiqueta}</span>
        {max && (
          <span
            className={cn(
              "text-xs font-normal",
              valor.length > max ? "text-panel-error" : "text-panel-gray",
            )}
          >
            {valor.length} / {max}
          </span>
        )}
      </label>
      <input
        id={id}
        value={valor}
        aria-invalid={error ? true : undefined}
        onChange={(ev) =>
          editor().fijar(
            docId,
            ruta,
            opcional && !ev.target.value ? undefined : ev.target.value,
          )
        }
        className={entrada}
      />
      {docId !== config().sharedInfo.docId && <VariableChips texto={valor} />}
      {nota && <p className="mt-1 text-xs text-panel-gray">{nota}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs text-panel-error">
          {error}
        </p>
      )}
    </div>
  );
}
