/**
 * Chips of the variables a text uses («correo: hola@…»), with a help that explains how they are used
 * and opens «Información compartida». A variable that does not exist is marked.
 */
import { CircleHelp } from "lucide-react";
import { variablesIn } from "../../schema/variables.ts";
import { config } from "../config.ts";
import { showSharedInfo, useEditor } from "../store.ts";

export function VariableChips({ text }: { text: string }) {
  const e = useEditor();
  const used = [...new Set(variablesIn(text))];
  if (!used.length) return null;
  const { docId, variables, values } = config().sharedInfo;
  const variableValues = values(e.docs[docId]);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {used.map((k) => {
        const exists = variables.some((v) => v.key === k);
        return (
          <span
            key={k}
            className={
              exists
                ? "max-w-full truncate rounded-full bg-panel-sheet px-2 py-0.5 text-xs"
                : "rounded-full bg-panel-error/10 px-2 py-0.5 text-xs text-panel-error"
            }
          >
            {exists
              ? `${k}: ${variableValues[k] || "(vacío)"}`
              : `{${k}} no existe`}
          </span>
        );
      })}
      <button
        type="button"
        onClick={() => showSharedInfo(true)}
        title="Las palabras entre llaves se cambian por la información compartida. Clic para verla o editarla."
        aria-label="Qué son las variables: abre Información compartida"
        className="grid size-6 place-items-center rounded-full text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
      >
        <CircleHelp aria-hidden className="size-4" />
      </button>
    </div>
  );
}
