/**
 * The «Agregar sección» catalog, by groups: each section with a real thumbnail, drawn with the site's
 * component and example content (basic types, their example text; the others, a copy of the one the
 * site already uses), so it shows how it will look before adding it.
 */
import {
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { CATALOG } from "../sections.ts";
import { canvasConfig } from "./canvas-config.ts";

type TipoSeccion = string;

/**
 * The example section painted at 1040 px (still the computer view, with less margin than at 1280)
 * and scaled to fit whole in the thumbnail, centered
 * (it used to sit at the top, small and with a lot of white). inert: it is only to look at.
 */
const ANCHO = 1040;

/** If a thumbnail cannot be painted, it stays blank: the gallery keeps working. */
class Respaldo extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

function Miniatura({
  tipo,
  variante,
}: {
  tipo: TipoSeccion;
  variante?: string;
}) {
  const caja = useRef<HTMLSpanElement>(null);
  const contenido = useRef<HTMLSpanElement>(null);
  const [ajuste, setAjuste] = useState<CSSProperties>({ opacity: 0 });
  const ejemplo = window.parent.editor!.ejemplo;
  const { SectionPreview } = canvasConfig();
  useLayoutEffect(() => {
    const c = caja.current;
    const s = contenido.current;
    if (!c || !s) return;
    const ancho = c.clientWidth;
    const alto = c.clientHeight;
    const h = s.scrollHeight;
    const e = Math.min(ancho / ANCHO, alto / h);
    setAjuste({
      transform: `translate(${(ancho - ANCHO * e) / 2}px, ${(alto - h * e) / 2}px) scale(${e})`,
    });
  }, []);
  return (
    <span ref={caja} className="ed-miniatura" aria-hidden inert>
      <span
        ref={contenido}
        className="ed-miniatura-escala"
        style={{ width: ANCHO, ...ajuste }}
      >
        <Respaldo>
          {/* The section painted by the site, with its own router */}
          <SectionPreview section={ejemplo(tipo, variante)} />
        </Respaldo>
      </span>
    </span>
  );
}

export function Gallery({
  agregar,
  cerrar,
}: {
  agregar: (tipo: TipoSeccion, variante?: string) => void;
  cerrar: () => void;
}) {
  useEffect(() => {
    // On closing, the focus goes back to the «Agregar sección» button that opened it
    const antes = document.activeElement as HTMLElement | null;
    const f = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    addEventListener("keydown", f);
    // While open, the page behind does not move: neither with the wheel over the dark backdrop nor when
    // the gallery's list reaches its end (see also overscroll-behavior in canvas.css)
    const html = document.documentElement;
    html.classList.add("ed-sin-scroll");
    return () => {
      removeEventListener("keydown", f);
      html.classList.remove("ed-sin-scroll");
      if (antes?.isConnected) antes.focus();
    };
  }, [cerrar]);
  return (
    <div
      className="ed-galeria"
      role="dialog"
      aria-modal
      aria-label="Agregar sección"
      onMouseDown={cerrar}
    >
      <div className="ed-galeria-caja" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ed-galeria-cabecera">
          <h2>Agregar sección</h2>
          <button type="button" onClick={cerrar}>
            Cerrar
          </button>
        </div>
        <div className="ed-galeria-grupos">
          {CATALOG().map(({ group: grupo, entries: entradas }, g) => (
            <section key={grupo} aria-labelledby={`ed-grupo-${g}`}>
              <h3 id={`ed-grupo-${g}`}>{grupo}</h3>
              <ul>
                {entradas.map((x, i) => (
                  <li key={`${x.type}:${x.variant ?? ""}`}>
                    <button
                      type="button"
                      autoFocus={g === 0 && i === 0}
                      onClick={() => agregar(x.type, x.variant)}
                    >
                      {/* inert: the thumbnail is only to look at; its buttons and links are not used */}
                      <Miniatura tipo={x.type} variante={x.variant} />
                      <span className="ed-galeria-nombre">{x.name}</span>
                      <span className="ed-galeria-texto">{x.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
