/**
 * Help next to a title or an option: an icon that shows its text on hover, on keyboard focus or on
 * touch. Unlike Tip (which only repeats a button's name), its text is information: screen readers
 * read it, it spans several lines and it works on touch screens.
 * It is fixed on the screen (the panel's scroll does not cut it), below the icon or above if it does not fit.
 * It closes with Esc, on touching outside or on scrolling.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";

/** Minimum margin with the screen's edge */
const MARGEN = 8;

export function Help({ sobre, texto }: { sobre: string; texto: string }) {
  const id = useId();
  const caja = useRef<HTMLSpanElement>(null);
  const globo = useRef<HTMLSpanElement>(null);
  const [abierta, setAbierta] = useState(false);
  const [lugar, setLugar] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const b = caja.current?.getBoundingClientRect();
    const g = globo.current;
    if (!abierta || !b || !g) return;
    const { offsetWidth: ancho, offsetHeight: alto } = g;
    const { clientWidth, clientHeight } = document.documentElement;
    setLugar({
      left: Math.max(
        MARGEN,
        Math.min(
          b.left + b.width / 2 - ancho / 2,
          clientWidth - ancho - MARGEN,
        ),
      ),
      top: b.bottom + alto + MARGEN > clientHeight ? b.top - alto : b.bottom,
    });
  }, [abierta]);

  useEffect(() => {
    if (!abierta) return;
    const cerrar = () => setAbierta(false);
    const fuera = (ev: PointerEvent) =>
      !caja.current?.contains(ev.target as Node) && cerrar();
    const tecla = (ev: KeyboardEvent) => ev.key === "Escape" && cerrar();
    addEventListener("pointerdown", fuera);
    addEventListener("keydown", tecla);
    addEventListener("scroll", cerrar, true);
    addEventListener("resize", cerrar);
    return () => {
      removeEventListener("pointerdown", fuera);
      removeEventListener("keydown", tecla);
      removeEventListener("scroll", cerrar, true);
      removeEventListener("resize", cerrar);
    };
  }, [abierta]);

  return (
    <span
      ref={caja}
      className="inline-flex shrink-0"
      onMouseEnter={() => setAbierta(true)}
      onMouseLeave={() => setAbierta(false)}
    >
      <button
        type="button"
        aria-label={`Ayuda: ${sobre}`}
        aria-describedby={id}
        onFocus={() => setAbierta(true)}
        onBlur={() => setAbierta(false)}
        onClick={() => setAbierta(true)}
        className="grid size-6 place-items-center rounded-full text-panel-gray hover:text-panel-ink"
      >
        <CircleAlert aria-hidden className="size-4" />
      </button>
      {/* Always on the page (it describes the icon); the padding joins the icon and the bubble, so it
          can be read with the mouse over it */}
      <span
        ref={globo}
        id={id}
        role="tooltip"
        style={lugar}
        className={
          abierta
            ? // text-wrap: dentro de un título heredaría líneas parejas (balance), y sobraría ancho
              "fixed z-50 block w-max max-w-65 py-1.5 text-wrap"
            : "hidden"
        }
      >
        <span className="block rounded-sm bg-panel-ink px-2.5 py-1.5 text-xs leading-normal font-normal text-white shadow-[0_4px_12px_rgb(28_36_48/0.2)]">
          {texto}
        </span>
      </span>
    </span>
  );
}
