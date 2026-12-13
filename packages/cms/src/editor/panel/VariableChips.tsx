/**
 * Chips of the variables a text uses («correo: hola@…»), with a help that explains how they are used
 * and opens «Información compartida». A variable that does not exist is marked.
 */
import { CircleHelp } from "lucide-react";
import { variablesIn as variablesEn } from "../../schema/variables.ts";
import { config } from "../config.ts";
import { showSharedInfo, useEditor } from "../store.ts";

export function VariableChips({ texto }: { texto: string }) {
  const e = useEditor();
  const usadas = [...new Set(variablesEn(texto))];
  if (!usadas.length) return null;
  const { docId, variables, values } = config().sharedInfo;
  const valores = values(e.docs[docId]);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {usadas.map((k) => {
        const existe = variables.some((v) => v.clave === k);
        return (
          <span
            key={k}
            className={
              existe
                ? "max-w-full truncate rounded-full bg-panel-sheet px-2 py-0.5 text-xs"
                : "rounded-full bg-panel-error/10 px-2 py-0.5 text-xs text-panel-error"
            }
          >
            {existe ? `${k}: ${valores[k] || "(vacío)"}` : `{${k}} no existe`}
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
