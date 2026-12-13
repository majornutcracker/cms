/**
 * Container of the settings of what is selected. On a computer it is the right column; on phones and
 * tablets, a sheet below that pushes the canvas up (it does not cover it: the end of the page can
 * still be reached by scrolling). It can always be closed: closing clears the selection.
 *
 * On phones and tablets, while the keyboard is open to type on the page (not in the sheet), the sheet
 * hides and leaves all the room to the text; when the keyboard closes, it comes back.
 */
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { X } from "lucide-react";

/**
 * Must the sheet hide? On screens under 1024 px, with the keyboard open (the visible area is more than
 * 150 px shorter than the window) and the focus outside the sheet (in the canvas).
 */
function useOcultaPorTeclado(hoja: RefObject<HTMLElement | null>) {
  const [oculta, setOculta] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const pantalla = matchMedia("(max-width: 63.999rem)");
    const revisar = () => {
      // With zoom, the visible area shrinks too: compared at scale 1
      const teclado = innerHeight - vv.height * vv.scale > 150;
      const fuera = !hoja.current?.contains(document.activeElement);
      setOculta(pantalla.matches && teclado && fuera);
    };
    // Moving the focus from the sheet to the canvas (with the keyboard open) fires no focusin on this
    // page: it is also checked on losing it, when the browser has already moved the focus
    const despues = () => setTimeout(revisar);
    vv.addEventListener("resize", revisar);
    addEventListener("focusin", revisar);
    addEventListener("focusout", despues);
    return () => {
      vv.removeEventListener("resize", revisar);
      removeEventListener("focusin", revisar);
      removeEventListener("focusout", despues);
    };
  }, [hoja]);
  return oculta;
}

export function SidePanel({
  etiqueta,
  children,
  cerrable = true,
  altoHoja = "max-h-[55dvh]",
  className,
}: {
  etiqueta: string;
  children: ReactNode;
  /** With the X that clears the selection (the Avisos tab has nothing to close) */
  cerrable?: boolean;
  /** Maximum height of the sheet on phones and tablets */
  altoHoja?: string;
  /** Extra classes (for example, another width on a computer) */
  className?: string;
}) {
  const hoja = useRef<HTMLElement>(null);
  const oculta = useOcultaPorTeclado(hoja);
  return (
    <aside
      ref={hoja}
      aria-label={etiqueta}
      className={[
        // With !: some sheets are flex (Avisos)
        oculta && "hidden!",
        "relative shrink-0 overflow-x-hidden overflow-y-auto bg-white p-4",
        // Phones and tablets: a sheet below, in the flow (the canvas shrinks above it, not covered)
        altoHoja,
        "w-full rounded-t-2xl border-t border-panel-line pt-6 shadow-[0_-8px_24px_rgb(28_36_48/0.12)]",
        // Computer: a column on the right
        "lg:max-h-none lg:w-80 lg:rounded-none lg:border-t-0 lg:border-l lg:pt-4 lg:shadow-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Handle of the sheet (phone only) */}
      <span
        aria-hidden
        className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-panel-line lg:hidden"
      />
      {cerrable && (
        <button
          type="button"
          aria-label="Cerrar los ajustes"
          title="Cerrar"
          onClick={() => window.editor!.seleccionar(null)}
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-md text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
        >
          <X aria-hidden className="size-4" />
        </button>
      )}
      {children}
    </aside>
  );
}
