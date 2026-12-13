/**
 * The page as it looks on the site, inside a same-origin iframe (lienzo.html) with the width of each
 * screen. In «Tablet» and «Celular» it also simulates the device's window (its height, with its own
 * scroll, inside a frame); in «Computadora» it uses all the available height. If it does not fit, it
 * shrinks without changing its design. On a phone (the screen, not the room the side panel leaves),
 * the canvas takes the whole width and the page looks as on that phone.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "../cn.ts";
import { HEIGHT, WIDTH, type DeviceSize } from "./sizes.ts";

/**
 * Is the panel used on a phone? A screen under 768 px (md, where the size buttons hide). It depends on
 * the screen and not on the canvas box: narrowing the window with the side panel open, the box went
 * under 768 and the canvas jumped to «celular» while on «Computadora».
 */
const CELULAR = "(max-width: 47.999rem)";
function useEnCelular() {
  const [si, setSi] = useState(() => matchMedia(CELULAR).matches);
  useEffect(() => {
    const m = matchMedia(CELULAR);
    const f = () => setSi(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return si;
}

export function Canvas({ tamano }: { tamano: DeviceSize }) {
  const caja = useRef<HTMLDivElement>(null);
  const [caja$, setCaja] = useState({ ancho: 1280, alto: 800 });

  // The room for the page (without the box's padding). Measured on mount, when the box changes and
  // when the window changes: the observer does not always deliver the initial size, and the canvas
  // stayed computed for 1280 px in a narrower box
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => {
      const cs = getComputedStyle(el);
      setCaja({
        ancho:
          el.clientWidth -
          parseFloat(cs.paddingLeft) -
          parseFloat(cs.paddingRight),
        alto:
          el.clientHeight -
          parseFloat(cs.paddingTop) -
          parseFloat(cs.paddingBottom),
      });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    addEventListener("resize", medir);
    return () => {
      ro.disconnect();
      removeEventListener("resize", medir);
    };
  }, []);

  // On a phone, no margin and at the real width
  const movil = useEnCelular();
  const margen = movil ? 0 : 48;
  const disponible = {
    ancho: caja$.ancho - margen,
    alto: caja$.alto - margen,
  };
  const ancho = WIDTH[tamano];
  const dispositivo = HEIGHT[tamano] ?? undefined;
  // The whole device (width and height) fits in the room; the computer, only the width
  const escala = Math.min(
    1,
    disponible.ancho / ancho,
    dispositivo ? disponible.alto / dispositivo : 1,
  );
  const alto = dispositivo ?? disponible.alto / escala;
  return (
    <div
      ref={caja}
      // A click on the grid, outside the page, clears the selection
      onClick={(ev) =>
        ev.target === ev.currentTarget && window.editor?.seleccionar(null)
      }
      className={
        movil
          ? "h-full overflow-hidden"
          : cn(
              "panel-paper h-full overflow-hidden p-6",
              !!dispositivo && "flex items-center justify-center",
            )
      }
    >
      {/* On a phone, the whole width and height by CSS: it does not depend on measuring the box (when
          opening the panel on a phone, a measure that came late left the canvas at 1280 px and the page
          with horizontal scroll). The same elements in every case: the iframe does not load again.
          Tablet and phone have a light frame, like the edge of the device's screen */}
      <div
        className={cn(
          "mx-auto shrink-0 overflow-hidden bg-white shadow-[0_2px_12px_rgb(28_36_48/0.12)]",
          movil
            ? "rounded-md"
            : dispositivo
              ? cn(
                  "box-content border-[6px] border-white ring-1 ring-panel-line",
                  tamano === "celular" ? "rounded-[2rem]" : "rounded-[1.5rem]",
                )
              : "rounded-md",
        )}
        style={
          movil
            ? { width: "100%", height: "100%" }
            : { width: ancho * escala, height: alto * escala }
        }
      >
        <iframe
          title="Página que se está editando"
          src="/lienzo.html"
          style={{
            width: movil ? "100%" : ancho,
            height: movil ? "100%" : alto,
            transform: movil ? undefined : `scale(${escala})`,
            transformOrigin: "0 0",
            border: 0,
            display: "block",
          }}
        />
      </div>
    </div>
  );
}
