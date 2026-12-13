/**
 * Collapsible card of an element of a list (a button of the ribbon, an option of a dropdown): folded,
 * it is a row with its text and what it does; unfolded, it shows all its settings. The row keeps the
 * controls to reorder and remove it.
 */
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronRight, X } from "lucide-react";
import { cn } from "../cn.ts";

const iconoBoton =
  "grid size-7 shrink-0 place-items-center rounded hover:bg-panel-sheet disabled:opacity-30 disabled:hover:bg-transparent";

export function CollapsibleCard({
  titulo,
  resumen,
  abierta,
  alternar,
  conError,
  nombre,
  subir,
  bajar,
  quitar,
  children,
}: {
  titulo: string;
  /** What it does, in one line («Lleva a Conócenos») */
  resumen: string;
  abierta: boolean;
  alternar: () => void;
  conError?: boolean;
  /** «botón 2», for the accessible names of the controls */
  nombre: string;
  subir?: () => void;
  bajar?: () => void;
  /** Without the prop, there is no remove button; with null, the button is there but disabled (it is the minimum) */
  quitar?: (() => void) | null;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "rounded-md border bg-white",
        abierta ? "border-panel-ink" : "border-panel-line",
        conError && !abierta && "border-panel-error",
      )}
    >
      <div className="flex items-center gap-1 py-1 pr-1 pl-2">
        <button
          type="button"
          aria-expanded={abierta}
          onClick={alternar}
          className="flex min-w-0 flex-1 items-center gap-2 rounded py-1 text-left"
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-panel-gray transition-transform",
              abierta && "rotate-90",
            )}
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">
              {titulo || "Sin texto"}
            </span>
            <span
              className={cn(
                "block truncate text-xs",
                conError ? "text-panel-error" : "text-panel-gray",
              )}
            >
              {conError ? "Hay algo por corregir" : resumen}
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-label={`Subir ${nombre}`}
          disabled={!subir}
          onClick={subir}
          className={iconoBoton}
        >
          <ArrowUp aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          aria-label={`Bajar ${nombre}`}
          disabled={!bajar}
          onClick={bajar}
          className={iconoBoton}
        >
          <ArrowDown aria-hidden className="size-4" />
        </button>
        {quitar !== undefined && (
          <button
            type="button"
            aria-label={`Quitar ${nombre}`}
            disabled={!quitar}
            onClick={quitar ?? undefined}
            className={iconoBoton}
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {abierta && (
        <div className="flex flex-col gap-3 border-t border-panel-line p-2">
          {children}
        </div>
      )}
    </li>
  );
}
