/**
 * Choose a photo from the site's catalog (no files are uploaded). Only those that fit that section
 * type are offered (`photos.fits` of the configuration: a cover needs its framing, for example).
 */
import { useId } from "react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";

export function PhotoPicker({
  etiqueta,
  valor,
  tipo,
  cambiar,
}: {
  etiqueta: string;
  valor: string;
  /** Type of the section */
  tipo: string;
  cambiar: (clave: string) => void;
}) {
  const id = useId();
  const { keys, fits, src } = config().photos;
  const opciones = keys.filter((c) => c === valor || fits(tipo, c));
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <p id={id} className="mb-1 text-sm font-medium">
        {etiqueta}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {opciones.map((c) => (
          <label
            key={c}
            className={cn(
              "relative cursor-pointer overflow-hidden rounded-md border-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-panel-highlight",
              c === valor
                ? "border-panel-ink"
                : "border-transparent hover:border-panel-line",
            )}
            title={c}
          >
            <input
              type="radio"
              name={id}
              className="sr-only"
              checked={c === valor}
              onChange={() => cambiar(c)}
            />
            <img
              src={src(c)}
              alt={c.replace(/-/g, " ")}
              className="aspect-square w-full object-cover"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
