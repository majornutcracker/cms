/**
 * Widgets of the header and the footer in the canvas, like the elements of a section: hovering marks
 * them; a click (or the keyboard focus) chooses them and their settings open in the side panel. Those
 * that are part of a list (menu buttons, legal links, a brand's navigation) have the same bar as the
 * elements of the sections: move, duplicate and remove.
 */
import { useEffect, useState } from "react";
import { listOf, widgetName } from "../widgets.ts";
import { announce } from "./announce.ts";

const puente = () => window.parent.editor!;

type Marca = {
  docId: string;
  ruta: string;
  tipo: string;
  caja: DOMRect;
  /** Some other button of the list is on the same row: arrows ← → (otherwise ↑ ↓) */
  horizontal: boolean;
};

function leerMarca(el: HTMLElement): Marca {
  const [docId, ruta] = (el.dataset.edWidget ?? "").split("|");
  const caja = el.getBoundingClientRect();
  const hermanos = [...(el.parentElement?.children ?? [])].filter(
    (h) =>
      (h as HTMLElement).dataset?.edWidget &&
      h.getBoundingClientRect().width > 0,
  );
  const arribas = hermanos.map((h) => {
    const r = h.getBoundingClientRect();
    return r.top + r.height / 2;
  });
  return {
    docId,
    ruta,
    tipo: el.dataset.edTipo ?? "",
    caja,
    horizontal:
      hermanos.length < 2 ||
      arribas.some((a, i) =>
        arribas.some((b, j) => i !== j && Math.abs(a - b) < 12),
      ),
  };
}

/** The selected widget, looked up on the page (the first visible one: the menu repeats in the footer) */
function buscar(docId: string, ruta: string) {
  const todos = [
    ...document.querySelectorAll<HTMLElement>(
      `[data-ed-widget="${docId}|${ruta}"]`,
    ),
  ];
  return todos.find((el) => el.getBoundingClientRect().width > 0) ?? null;
}

export function WidgetControls() {
  const [sobre, setSobre] = useState<Marca | null>(null);
  const [, setRevision] = useState(0);

  useEffect(() => {
    const p = puente();
    const elegir = (e: Event) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-ed-widget]");
      if (!el) return;
      const { docId, ruta, tipo } = leerMarca(el);
      const s = p.seleccion();
      if (!(s && "widget" in s && s.docId === docId && s.widget === ruta))
        p.seleccionar({ docId, widget: ruta, tipo });
    };
    const mover = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest(".ed-widget-barra")) return;
      const el = t.closest<HTMLElement>("[data-ed-widget]");
      setSobre(el ? leerMarca(el) : null);
    };
    const refrescar = () => setRevision((r) => r + 1);
    document.addEventListener("mousedown", elegir, true);
    document.addEventListener("focusin", elegir);
    document.addEventListener("mouseover", mover);
    addEventListener("scroll", refrescar, true);
    addEventListener("resize", refrescar);
    const desuscribir = p.suscribir(() =>
      requestAnimationFrame(() => {
        setSobre(null);
        refrescar();
      }),
    );
    return () => {
      document.removeEventListener("mousedown", elegir, true);
      document.removeEventListener("focusin", elegir);
      document.removeEventListener("mouseover", mover);
      removeEventListener("scroll", refrescar, true);
      removeEventListener("resize", refrescar);
      desuscribir();
    };
  }, []);

  const p = puente();
  const s = p.seleccion();
  const elegido = s && "widget" in s ? buscar(s.docId, s.widget) : null;
  const marcaElegida = elegido ? leerMarca(elegido) : null;
  const item = marcaElegida ? listOf(marcaElegida.ruta) : null;
  const total = item
    ? ((p.valor(marcaElegida!.docId, item.lista) as unknown[]) ?? []).length
    : 0;
  const lim = item ? p.limites(marcaElegida!.docId, item.lista) : null;

  const mover = (a: number) => {
    if (!item || !marcaElegida) return;
    p.moverItem(marcaElegida.docId, item.lista, item.indice, a);
    p.seleccionar({
      docId: marcaElegida.docId,
      widget: `${item.lista}.${a}`,
      tipo: item.tipo,
    });
  };

  return (
    <>
      {sobre && (
        <div
          className="ed-widget-marco"
          aria-hidden
          style={{
            top: sobre.caja.top,
            left: sobre.caja.left,
            width: sobre.caja.width,
            height: sobre.caja.height,
          }}
        />
      )}
      {marcaElegida && (
        <>
          <div
            className="ed-widget-marco ed-widget-elegido"
            aria-hidden
            style={{
              top: marcaElegida.caja.top,
              left: marcaElegida.caja.left,
              width: marcaElegida.caja.width,
              height: marcaElegida.caja.height,
            }}
          />
          {item && (
            <div
              className="ed-widget-barra"
              role="toolbar"
              aria-label={`${widgetName(marcaElegida.tipo) ?? "Botón"}`}
              style={{
                // Above the button; if there is no room, below
                top:
                  marcaElegida.caja.top - 32 >= 4
                    ? marcaElegida.caja.top - 32
                    : marcaElegida.caja.bottom + 2,
                left: marcaElegida.caja.left,
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Mover antes"
                title="Mover antes"
                disabled={item.indice === 0}
                onClick={() => mover(item.indice - 1)}
              >
                {marcaElegida.horizontal ? "←" : "↑"}
              </button>
              <button
                type="button"
                aria-label="Mover después"
                title="Mover después"
                disabled={item.indice === total - 1}
                onClick={() => mover(item.indice + 1)}
              >
                {marcaElegida.horizontal ? "→" : "↓"}
              </button>
              <button
                type="button"
                disabled={!lim || total >= lim.max}
                title={
                  lim && total >= lim.max ? `Máximo ${lim.max}` : undefined
                }
                onClick={() => {
                  p.duplicarItem(marcaElegida.docId, item.lista, item.indice);
                  p.seleccionar({
                    docId: marcaElegida.docId,
                    widget: `${item.lista}.${item.indice + 1}`,
                    tipo: item.tipo,
                  });
                  announce("Botón duplicado");
                }}
              >
                Duplicar
              </button>
              <button
                type="button"
                disabled={!lim || total <= Math.max(lim.min, 1)}
                title={
                  lim && total <= lim.min ? `Mínimo ${lim.min}` : undefined
                }
                onClick={() => {
                  p.borrarItem(marcaElegida.docId, item.lista, item.indice);
                  p.seleccionar(null);
                  announce("Botón quitado");
                }}
              >
                Quitar
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
