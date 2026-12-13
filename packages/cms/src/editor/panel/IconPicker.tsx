/**
 * Icon picker: a button with the icon and its name that opens a panel with search and groups. Icons
 * show in a single color, as they end up in the circle.
 */
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";

const ICONOS = () => config().icons.files;
const CATALOGO_ICONOS = () => config().icons.catalog;
const delCatalogo = (clave: string) => config().icons.fromSite(clave);

/** The icon's drawing as a mask, in the text color. */
function Glifo({ clave, className }: { clave: string; className?: string }) {
  const url = ICONOS()[clave];
  if (!url) return <span className={className} />;
  return (
    <span
      aria-hidden
      className={cn("inline-block bg-current", className)}
      style={{
        mask: `url("${url}") center / contain no-repeat`,
        WebkitMask: `url("${url}") center / contain no-repeat`,
      }}
    />
  );
}

const sinTildes = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function IconPicker({
  valor,
  cambiar,
  etiqueta,
}: {
  valor: string;
  cambiar: (v: string) => void;
  etiqueta: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const caja = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!abierto) return;
    const fuera = (ev: MouseEvent) => {
      if (!caja.current?.contains(ev.target as Node)) setAbierto(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && setAbierto(false);
    addEventListener("mousedown", fuera);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("mousedown", fuera);
      removeEventListener("keydown", esc);
    };
  }, [abierto]);

  // A site icon with the same drawing as a catalog one shows with its name
  const elegido = delCatalogo(valor);
  const actual = CATALOGO_ICONOS().find((i) => i.clave === elegido);
  const q = sinTildes(busqueda.trim());
  const lista = CATALOGO_ICONOS().filter(
    (i) => !q || sinTildes(`${i.nombre} ${i.grupo}`).includes(q),
  );
  const grupos = [...new Set(lista.map((i) => i.grupo))];

  return (
    <div ref={caja} className="relative">
      <span id={id} className="mb-1 block text-sm font-medium">
        {etiqueta}
      </span>
      <button
        type="button"
        aria-labelledby={id}
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
        className="flex h-9 w-full items-center gap-2 rounded-md border border-panel-line bg-white px-2 text-sm"
      >
        <Glifo clave={valor} className="size-5 text-panel-ink" />
        <span className="flex-1 truncate text-left">
          {actual?.nombre ?? valor}
        </span>
        <ChevronDown aria-hidden className="size-4" />
      </button>
      {abierto && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 rounded-lg border border-panel-line bg-white p-2 shadow-[0_8px_24px_rgb(28_36_48/0.16)]">
          <input
            type="search"
            autoFocus
            placeholder="Buscar ícono"
            aria-label="Buscar ícono"
            value={busqueda}
            onChange={(ev) => setBusqueda(ev.target.value)}
            className="h-8 w-full rounded-md border border-panel-line px-2 text-sm"
          />
          <div className="mt-2 max-h-64 overflow-y-auto">
            {grupos.map((g) => (
              <div key={g} role="group" aria-label={g} className="mb-2">
                <p className="px-1 text-xs text-panel-gray">{g}</p>
                <div className="mt-1 grid grid-cols-4 gap-1">
                  {lista
                    .filter((i) => i.grupo === g)
                    .map((i) => (
                      <button
                        key={i.clave}
                        type="button"
                        aria-pressed={elegido === i.clave}
                        onClick={() => {
                          cambiar(i.clave);
                          setAbierto(false);
                        }}
                        className={cn(
                          "flex flex-col items-center gap-1 rounded-md p-1.5 text-[11px] leading-tight",
                          elegido === i.clave
                            ? "bg-panel-highlight"
                            : "hover:bg-panel-sheet",
                        )}
                      >
                        <Glifo clave={i.clave} className="size-5" />
                        {i.nombre}
                      </button>
                    ))}
                </div>
              </div>
            ))}
            {!lista.length && (
              <p className="p-2 text-sm text-panel-gray">
                No hay íconos con ese nombre.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
