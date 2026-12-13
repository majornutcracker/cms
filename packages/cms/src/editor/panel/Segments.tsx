import type { ReactNode } from "react";
import { cn } from "../cn.ts";
import { Help } from "./Help.tsx";

/** Segmented control: one option among a few (alignment, columns, the promotion's arrows). */
export function Segments<T extends string>({
  etiqueta,
  valor,
  opciones,
  cambiar,
  ayuda,
}: {
  etiqueta: string;
  valor: T;
  opciones: { valor: T; nombre: string; muestra?: ReactNode }[];
  cambiar: (v: T) => void;
  /** Explanation, in a tooltip next to the label */
  ayuda?: string;
}) {
  return (
    <div role="group" aria-label={etiqueta}>
      <div className="mb-1 flex items-center gap-1 text-sm font-medium">
        <p>{etiqueta}</p>
        {ayuda && <Help sobre={etiqueta} texto={ayuda} />}
      </div>
      <div className="flex gap-1 rounded-sm bg-panel-sheet p-0.5">
        {opciones.map((o) => (
          <button
            key={o.valor}
            type="button"
            aria-pressed={valor === o.valor}
            onClick={() => cambiar(o.valor)}
            className={cn(
              "flex h-8 flex-1 items-center justify-center gap-2 rounded-[6px] text-sm",
              valor === o.valor
                ? "bg-white font-medium shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                : "text-panel-gray hover:text-panel-ink",
            )}
          >
            {o.muestra}
            {o.nombre}
          </button>
        ))}
      </div>
    </div>
  );
}
