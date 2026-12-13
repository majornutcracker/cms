/**
 * Controls of the elements of a list (cards, questions, steps, paragraphs…): hovering one shows its
 * bar to move, duplicate or remove it. The site marks each element with `data-ed-lista` and
 * `data-ed-indice` (useItems).
 */
import { useEffect, useRef, useState } from "react";

const puente = () => window.parent.editor!;

type Item = {
  fija: boolean;
  min: number;
  max: number;
  docId: string;
  lista: string;
  indice: number;
  total: number;
  horizontal: boolean;
  duplicable: boolean;
  /** Element with fields (card, question…): it can be hidden on the site without removing it */
  ocultable: boolean;
  oculto: boolean;
  marco: DOMRect;
};

function leerItem(el: HTMLElement): Item | null {
  const [docId, lista] = (el.dataset.edLista ?? "").split("|");
  const indice = Number(el.dataset.edIndice);
  const valores = puente().valor(docId, lista);
  if (!Array.isArray(valores)) return null;
  // List in a row (cards in a grid) or in a column (questions, paragraphs): it sets the arrows. If any two
  // elements share a row, it is a row that wraps to the next one: arrows ← → on all of them
  const hermanos = [...(el.parentElement?.children ?? [])].filter(
    (h) => (h as HTMLElement).dataset.edLista === el.dataset.edLista,
  );
  const arribas = hermanos.map((h) =>
    Math.round(h.getBoundingClientRect().top),
  );
  const marco = el.getBoundingClientRect();
  const horizontal = arribas.some((a, i) =>
    arribas.some((b, j) => i !== j && Math.abs(a - b) < 8),
  );
  const valor = valores[indice];
  const { fija, min, max } = puente().limites(docId, lista);
  return {
    fija,
    min,
    max,
    docId,
    lista,
    indice,
    total: valores.length,
    horizontal,
    // Elements with an id (packages) are not duplicated: the id would repeat
    duplicable: !(valor && typeof valor === "object" && "id" in valor),
    ocultable: !!valor && typeof valor === "object" && !Array.isArray(valor),
    oculto: (valor as { visible?: boolean } | undefined)?.visible === false,
    marco,
  };
}

/**
 * Marks in the canvas the elements hidden on the site (`visible: false`), shown with a veil, and the
 * element chosen in the aside (`seleccion.elemento`), with an outline.
 */
function marcarOcultos() {
  const p = puente();
  const sel = p.seleccion();
  const elegido =
    sel && "indice" in sel && sel.elemento && /\.\d+$/.test(sel.elemento)
      ? `${sel.docId}|secciones.${sel.indice}.${sel.elemento}`
      : null;
  for (const el of document.querySelectorAll<HTMLElement>("[data-ed-lista]")) {
    const [docId, lista] = (el.dataset.edLista ?? "").split("|");
    const v = (p.valor(docId, lista) as unknown[] | undefined)?.[
      Number(el.dataset.edIndice)
    ] as { visible?: boolean } | undefined;
    if (v?.visible === false) el.dataset.edOculta = "";
    else delete el.dataset.edOculta;
    if (
      elegido === `${el.dataset.edLista}.${el.dataset.edIndice}` &&
      v &&
      typeof v === "object"
    )
      el.dataset.edElegido = "";
    else delete el.dataset.edElegido;
  }
}

/** The element marked by a `data-ed-lista` and an index, if it is still on the page. */
const buscar = (lista: string, indice: number) =>
  [...document.querySelectorAll<HTMLElement>("[data-ed-lista]")].find(
    (el) =>
      el.dataset.edLista === lista && Number(el.dataset.edIndice) === indice,
  ) ?? null;

/** Key of the element on the page («docId|path of the list»), like its `data-ed-lista`. */
const claveDe = (i: Item) => `${i.docId}|${i.lista}`;

/**
 * The bar of an element. Hovering shows it over the element below; a click pins it to that element
 * (the others are only marked on hover), until another one is chosen, there is a click outside or Esc
 * is pressed. That way it can be reached even when the elements touch (the checks of a card). Without a
 * click, while the pointer goes straight up to the bar, it does not jump to the element above.
 */
export function ItemControls() {
  const [item, setItem] = useState<Item | null>(null);
  /** With the bar pinned to one, the element under the mouse (only marked) */
  const [marcado, setMarcado] = useState<HTMLElement | null>(null);
  const [, remedir] = useState(0);
  const [fijo, setFijo] = useState<{ lista: string; indice: number } | null>(
    null,
  );
  const actual = useRef<Item | null>(null);
  actual.current = item;
  const fijoRef = useRef(fijo);
  fijoRef.current = fijo;
  const barra = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // After each change, once React has painted
    const marcar = () => requestAnimationFrame(marcarOcultos);
    marcar();
    const dejarDeMarcar = puente().suscribir(marcar);
    /** Reads the pinned element again (it moved, changed place or there was scrolling). */
    const releerFijo = () =>
      requestAnimationFrame(() => {
        const f = fijoRef.current;
        if (!f) return;
        const el = buscar(f.lista, f.indice);
        if (!el) {
          setFijo(null);
          setItem(null);
          return;
        }
        setItem(leerItem(el));
      });
    const sobre = (e: globalThis.MouseEvent) => {
      const t = e.target as Element;
      if (t.closest(".ed-item-barra")) return;
      const el = t.closest<HTMLElement>("[data-ed-lista]");
      // With a pinned element, the others are only marked
      if (fijoRef.current) {
        const f = fijoRef.current;
        setMarcado(
          el &&
            !(
              el.dataset.edLista === f.lista &&
              Number(el.dataset.edIndice) === f.indice
            )
            ? el
            : null,
        );
        return;
      }
      // On the way to the bar, which sits above the element: in that strip (as wide as the bar) the element
      // does not change, even if the pointer crosses the one above
      const m = actual.current?.marco;
      const b = barra.current?.getBoundingClientRect();
      if (
        m &&
        e.clientX >= m.left &&
        e.clientX <= Math.max(m.right, b?.right ?? 0) &&
        e.clientY >= m.top - 36 &&
        e.clientY <= m.top &&
        (!el || !b || e.clientX <= b.right)
      )
        return;
      setItem(el ? leerItem(el) : null);
    };
    // A click on an element pins the bar to it; outside the elements, it releases it
    const clic = (e: globalThis.MouseEvent) => {
      const t = e.target as Element;
      if (t.closest(".ed-item-barra")) return;
      const el = t.closest<HTMLElement>("[data-ed-lista]");
      setMarcado(null);
      if (!el) {
        setFijo(null);
        return;
      }
      setFijo({
        lista: el.dataset.edLista ?? "",
        indice: Number(el.dataset.edIndice),
      });
      setItem(leerItem(el));
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && fijoRef.current) {
        setFijo(null);
        setItem(null);
      }
    };
    const salir = () => {
      setMarcado(null);
      if (!fijoRef.current) setItem(null);
    };
    const alCambiar = () => {
      setMarcado(null);
      if (fijoRef.current) releerFijo();
      else setItem(null);
    };
    document.addEventListener("mouseover", sobre);
    document.addEventListener("mousedown", clic, true);
    document.addEventListener("keydown", tecla);
    // With the keyboard: the bar shows when entering an element (it moves with Alt + arrows)
    const foco = (e: FocusEvent) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-ed-lista]");
      if (el && !fijoRef.current) setItem(leerItem(el));
    };
    document.addEventListener("focusin", foco);
    document.addEventListener("mouseleave", salir);
    addEventListener("scroll", alCambiar, true);
    const desuscribir = puente().suscribir(alCambiar);
    return () => {
      document.removeEventListener("mouseover", sobre);
      document.removeEventListener("mousedown", clic, true);
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("focusin", foco);
      document.removeEventListener("mouseleave", salir);
      removeEventListener("scroll", alCambiar, true);
      desuscribir();
      dejarDeMarcar();
    };
  }, []);

  // If the element changes size or place (a question that opens), the frame and the bar are measured
  // again
  const clave = item ? `${claveDe(item)}#${item.indice}` : null;
  useEffect(() => {
    if (!clave) return;
    const i = clave.lastIndexOf("#");
    const el = buscar(clave.slice(0, i), Number(clave.slice(i + 1)));
    if (!el) return;
    const medir = new ResizeObserver(() => {
      const nuevo = leerItem(el);
      if (nuevo) setItem(nuevo);
    });
    medir.observe(el);
    // The list too: if one above opens, this one moves down and the bar with it
    if (el.parentElement) medir.observe(el.parentElement);
    return () => medir.disconnect();
  }, [clave]);

  // The same with the marked element
  useEffect(() => {
    if (!marcado) return;
    const medir = new ResizeObserver(() => remedir((n) => n + 1));
    medir.observe(marcado);
    return () => medir.disconnect();
  }, [marcado]);

  if (!item) return null;
  const { docId, lista, indice, total, horizontal, marco } = item;
  const marcadoRect = marcado?.isConnected
    ? marcado.getBoundingClientRect()
    : null;
  const p = puente();
  const esFijo =
    !!fijo && fijo.lista === claveDe(item) && fijo.indice === indice;
  const elegidoEnLaPagina =
    esFijo && !!buscar(claveDe(item), indice)?.hasAttribute("data-ed-elegido");
  /** Moves the element; if the bar was pinned to it, it follows it to its new place. */
  const mover = (a: number) => {
    if (esFijo) setFijo({ lista: claveDe(item), indice: a });
    // If it is the chosen element (the side panel's), the selection follows it too
    const sel = p.seleccion();
    const m = /^secciones\.(\d+)\.(.+)$/.exec(lista);
    const elegido =
      sel &&
      "indice" in sel &&
      m &&
      sel.docId === docId &&
      sel.indice === Number(m[1])
        ? sel.elemento
        : undefined;
    p.moverItem(docId, lista, indice, a);
    if (m && elegido === `${m[2]}.${indice}`)
      p.seleccionar({ docId, indice: Number(m[1]), elemento: `${m[2]}.${a}` });
  };
  return (
    <>
      {/* The chosen element already has its yellow outline: the dotted one is for the others */}
      {!elegidoEnLaPagina && (
        <div
          className="ed-item-marco"
          aria-hidden
          style={{
            top: marco.top,
            left: marco.left,
            width: marco.width,
            height: marco.height,
          }}
        />
      )}
      {marcadoRect && (
        <div
          className="ed-item-marco"
          aria-hidden
          style={{
            top: marcadoRect.top,
            left: marcadoRect.left,
            width: marcadoRect.width,
            height: marcadoRect.height,
          }}
        />
      )}
      <div
        ref={barra}
        className="ed-item-barra"
        role="toolbar"
        aria-label="Elemento de la lista (con el teclado: Alt + flechas)"
        // Above the element, outside of it (if there is no room above, below)
        style={{
          top: marco.top - 32 >= 4 ? marco.top - 32 : marco.bottom + 2,
          left: marco.left,
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Mover antes"
          title="Mover antes"
          disabled={indice === 0}
          onClick={() => mover(indice - 1)}
        >
          {horizontal ? "←" : "↑"}
        </button>
        <button
          type="button"
          aria-label="Mover después"
          title="Mover después"
          disabled={indice === total - 1}
          onClick={() => mover(indice + 1)}
        >
          {horizontal ? "→" : "↓"}
        </button>
        {/* Lists of a fixed size (the steps, the figures) can only be reordered */}
        {!item.fija && item.duplicable && (
          <button
            type="button"
            disabled={total >= item.max}
            title={total >= item.max ? `Máximo ${item.max}` : undefined}
            onClick={() => p.duplicarItem(docId, lista, indice)}
          >
            Duplicar
          </button>
        )}
        {item.ocultable && (
          <button
            type="button"
            title={
              item.oculto
                ? "Volver a mostrarlo en el sitio"
                : "No sale en el sitio, pero no se borra"
            }
            onClick={() =>
              p.fijar(
                docId,
                `${lista}.${indice}.visible`,
                item.oculto ? undefined : false,
              )
            }
          >
            {item.oculto ? "Mostrar" : "Ocultar"}
          </button>
        )}
        {!item.fija && (
          <button
            type="button"
            disabled={total <= Math.max(item.min, 1)}
            title={total <= item.min ? `Mínimo ${item.min}` : undefined}
            onClick={() => {
              if (esFijo) setFijo(null);
              p.borrarItem(docId, lista, indice);
            }}
          >
            Quitar
          </button>
        )}
      </div>
    </>
  );
}
