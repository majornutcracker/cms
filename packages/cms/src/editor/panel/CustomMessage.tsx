/**
 * A WhatsApp button's own message: the text that is sent, only for that button (instead of one of the
 * shared messages of «Información compartida»).
 */
import { useId } from "react";
import { MAX_CUSTOM_MESSAGE as MAX_MENSAJE } from "../../schema/fields.ts";
import { config } from "../config.ts";
import { cn } from "../cn.ts";

export function CustomMessage({
  valor,
  cambiar,
}: {
  valor: string;
  cambiar: (texto: string) => void;
}) {
  const id = useId();
  const n = valor.length;
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-medium text-panel-gray"
      >
        Mensaje que se envía
      </label>
      <textarea
        id={id}
        rows={3}
        value={valor}
        placeholder={config().copy.customMessageExample}
        onChange={(ev) => cambiar(ev.target.value)}
        aria-describedby={`${id}-ayuda`}
        className="w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink"
      />
      <p
        id={`${id}-ayuda`}
        className="mt-0.5 flex justify-between gap-2 text-xs text-panel-gray"
      >
        <span>
          Solo para este botón: no cambia con la información compartida.
        </span>
        <span className={cn("shrink-0", n > MAX_MENSAJE && "text-panel-error")}>
          {n} / {MAX_MENSAJE}
        </span>
      </p>
    </div>
  );
}
