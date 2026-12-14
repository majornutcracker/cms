/**
 * Controls of the elements of a list (cards, questions, steps, paragraphs…): hovering one shows its
 * bar to move, duplicate or remove it. The site marks each element with `data-ed-list` and
 * `data-ed-index` (useItems).
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const bridge = () => window.parent.editor!;

type Item = {
  fixed: boolean;
  min: number;
  max: number;
  docId: string;
  list: string;
  index: number;
  total: number;
  horizontal: boolean;
  duplicable: boolean;
  /** Element with fields (card, question…): it can be hidden on the site without removing it */
  hideable: boolean;
  hidden: boolean;
  frame: DOMRect;
};

function readItem(el: HTMLElement): Item | null {
  const [docId, list] = (el.dataset.edList ?? "").split("|");
  const index = Number(el.dataset.edIndex);
  const values = bridge().value(docId, list);
  if (!Array.isArray(values)) return null;
  // List in a row (cards in a grid) or in a column (questions, paragraphs): it sets the arrows. If any two
  // elements share a row, it is a row that wraps to the next one: arrows ← → on all of them
  const siblings = [...(el.parentElement?.children ?? [])].filter(
    (h) => (h as HTMLElement).dataset.edList === el.dataset.edList,
  );
  const tops = siblings.map((h) => Math.round(h.getBoundingClientRect().top));
  const frame = el.getBoundingClientRect();
  const horizontal = tops.some((a, i) =>
    tops.some((b, j) => i !== j && Math.abs(a - b) < 8),
  );
  const value = values[index];
  const { fixed, min, max } = bridge().limits(docId, list);
  return {
    fixed,
    min,
    max,
    docId,
    list,
    index,
    total: values.length,
    horizontal,
    // Elements with an id (packages) are not duplicated: the id would repeat
    duplicable: !(value && typeof value === "object" && "id" in value),
    hideable: !!value && typeof value === "object" && !Array.isArray(value),
    hidden: (value as { visible?: boolean } | undefined)?.visible === false,
    frame,
  };
}

/**
 * Marks in the canvas the elements hidden on the site (`visible: false`), shown with a veil, and the
 * element chosen in the aside (`seleccion.elemento`), with an outline.
 */
function markHidden() {
  const p = bridge();
  const sel = p.selection();
  const chosen =
    sel && "index" in sel && sel.element && /\.\d+$/.test(sel.element)
      ? `${sel.docId}|secciones.${sel.index}.${sel.element}`
      : null;
  for (const el of document.querySelectorAll<HTMLElement>("[data-ed-list]")) {
    const [docId, list] = (el.dataset.edList ?? "").split("|");
    const v = (p.value(docId, list) as unknown[] | undefined)?.[
      Number(el.dataset.edIndex)
    ] as { visible?: boolean } | undefined;
    if (v?.visible === false) el.dataset.edHidden = "";
    else delete el.dataset.edHidden;
    if (
      chosen === `${el.dataset.edList}.${el.dataset.edIndex}` &&
      v &&
      typeof v === "object"
    )
      el.dataset.edSelected = "";
    else delete el.dataset.edSelected;
  }
}

/** The element marked by a `data-ed-list` and an index, if it is still on the page. */
const search = (list: string, index: number) =>
  [...document.querySelectorAll<HTMLElement>("[data-ed-list]")].find(
    (el) => el.dataset.edList === list && Number(el.dataset.edIndex) === index,
  ) ?? null;

/** Key of the element on the page («docId|path of the list»), like its `data-ed-list`. */
const keyOf = (i: Item) => `${i.docId}|${i.list}`;

/**
 * The bar of an element. Hovering shows it over the element below; a click pins it to that element
 * (the others are only marked on hover), until another one is chosen, there is a click outside or Esc
 * is pressed. That way it can be reached even when the elements touch (the checks of a card). Without a
 * click, while the pointer goes straight up to the bar, it does not jump to the element above.
 */
export function ItemControls() {
  const [item, setItem] = useState<Item | null>(null);
  /** With the bar pinned to one, the element under the mouse (only marked) */
  const [marked, setMarked] = useState<HTMLElement | null>(null);
  const [, remeasure] = useState(0);
  const [pinned, setPinned] = useState<{ list: string; index: number } | null>(
    null,
  );
  const current = useRef<Item | null>(null);
  const pinnedRef = useRef(pinned);
  // The latest values for the listeners below, updated once React commits (never during the render)
  useLayoutEffect(() => {
    current.current = item;
    pinnedRef.current = pinned;
  });
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // After each change, once React has painted
    const mark = () => requestAnimationFrame(markHidden);
    mark();
    const unmark = bridge().subscribe(mark);
    /** Reads the pinned element again (it moved, changed place or there was scrolling). */
    const rereadFixed = () =>
      requestAnimationFrame(() => {
        const f = pinnedRef.current;
        if (!f) return;
        const el = search(f.list, f.index);
        if (!el) {
          setPinned(null);
          setItem(null);
          return;
        }
        setItem(readItem(el));
      });
    const over = (e: globalThis.MouseEvent) => {
      const t = e.target as Element;
      if (t.closest(".ed-item-bar")) return;
      const el = t.closest<HTMLElement>("[data-ed-list]");
      // With a pinned element, the others are only marked
      if (pinnedRef.current) {
        const f = pinnedRef.current;
        setMarked(
          el &&
            !(
              el.dataset.edList === f.list &&
              Number(el.dataset.edIndex) === f.index
            )
            ? el
            : null,
        );
        return;
      }
      // On the way to the bar, which sits above the element: in that strip (as wide as the bar) the element
      // does not change, even if the pointer crosses the one above
      const m = current.current?.frame;
      const b = bar.current?.getBoundingClientRect();
      if (
        m &&
        e.clientX >= m.left &&
        e.clientX <= Math.max(m.right, b?.right ?? 0) &&
        e.clientY >= m.top - 36 &&
        e.clientY <= m.top &&
        (!el || !b || e.clientX <= b.right)
      )
        return;
      setItem(el ? readItem(el) : null);
    };
    // A click on an element pins the bar to it; outside the elements, it releases it
    const click = (e: globalThis.MouseEvent) => {
      const t = e.target as Element;
      if (t.closest(".ed-item-bar")) return;
      const el = t.closest<HTMLElement>("[data-ed-list]");
      setMarked(null);
      if (!el) {
        setPinned(null);
        return;
      }
      setPinned({
        list: el.dataset.edList ?? "",
        index: Number(el.dataset.edIndex),
      });
      setItem(readItem(el));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && pinnedRef.current) {
        setPinned(null);
        setItem(null);
      }
    };
    const leave = () => {
      setMarked(null);
      if (!pinnedRef.current) setItem(null);
    };
    const onChange = () => {
      setMarked(null);
      if (pinnedRef.current) rereadFixed();
      else setItem(null);
    };
    document.addEventListener("mouseover", over);
    document.addEventListener("mousedown", click, true);
    document.addEventListener("keydown", key);
    // With the keyboard: the bar shows when entering an element (it moves with Alt + arrows)
    const focus = (e: FocusEvent) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-ed-list]");
      if (el && !pinnedRef.current) setItem(readItem(el));
    };
    document.addEventListener("focusin", focus);
    document.addEventListener("mouseleave", leave);
    addEventListener("scroll", onChange, true);
    const unsubscribe = bridge().subscribe(onChange);
    return () => {
      document.removeEventListener("mouseover", over);
      document.removeEventListener("mousedown", click, true);
      document.removeEventListener("keydown", key);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("mouseleave", leave);
      removeEventListener("scroll", onChange, true);
      unsubscribe();
      unmark();
    };
  }, []);

  // If the element changes size or place (a question that opens), the frame and the bar are measured
  // again
  const key = item ? `${keyOf(item)}#${item.index}` : null;
  useEffect(() => {
    if (!key) return;
    const i = key.lastIndexOf("#");
    const el = search(key.slice(0, i), Number(key.slice(i + 1)));
    if (!el) return;
    const measure = new ResizeObserver(() => {
      const measured = readItem(el);
      if (measured) setItem(measured);
    });
    measure.observe(el);
    // The list too: if one above opens, this one moves down and the bar with it
    if (el.parentElement) measure.observe(el.parentElement);
    return () => measure.disconnect();
  }, [key]);

  // The same with the marked element
  useEffect(() => {
    if (!marked) return;
    const measure = new ResizeObserver(() => remeasure((n) => n + 1));
    measure.observe(marked);
    return () => measure.disconnect();
  }, [marked]);

  if (!item) return null;
  const { docId, list, index, total, horizontal, frame } = item;
  const markedRect = marked?.isConnected
    ? marked.getBoundingClientRect()
    : null;
  const p = bridge();
  const isFixed =
    !!pinned && pinned.list === keyOf(item) && pinned.index === index;
  const chosenOnPage =
    isFixed && !!search(keyOf(item), index)?.hasAttribute("data-ed-selected");
  /** Moves the element; if the bar was pinned to it, it follows it to its new place. */
  const move = (a: number) => {
    if (isFixed) setPinned({ list: keyOf(item), index: a });
    // If it is the chosen element (the side panel's), the selection follows it too
    const sel = p.selection();
    const m = /^secciones\.(\d+)\.(.+)$/.exec(list);
    const chosen =
      sel &&
      "index" in sel &&
      m &&
      sel.docId === docId &&
      sel.index === Number(m[1])
        ? sel.element
        : undefined;
    p.moveItem(docId, list, index, a);
    if (m && chosen === `${m[2]}.${index}`)
      p.select({ docId, index: Number(m[1]), element: `${m[2]}.${a}` });
  };
  return (
    <>
      {/* The chosen element already has its yellow outline: the dotted one is for the others */}
      {!chosenOnPage && (
        <div
          className="ed-item-frame"
          aria-hidden
          style={{
            top: frame.top,
            left: frame.left,
            width: frame.width,
            height: frame.height,
          }}
        />
      )}
      {markedRect && (
        <div
          className="ed-item-frame"
          aria-hidden
          style={{
            top: markedRect.top,
            left: markedRect.left,
            width: markedRect.width,
            height: markedRect.height,
          }}
        />
      )}
      <div
        ref={bar}
        className="ed-item-bar"
        role="toolbar"
        aria-label="Elemento de la lista (con el teclado: Alt + flechas)"
        // Above the element, outside of it (if there is no room above, below)
        style={{
          top: frame.top - 32 >= 4 ? frame.top - 32 : frame.bottom + 2,
          left: frame.left,
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Mover antes"
          title="Mover antes"
          disabled={index === 0}
          onClick={() => move(index - 1)}
        >
          {horizontal ? "←" : "↑"}
        </button>
        <button
          type="button"
          aria-label="Mover después"
          title="Mover después"
          disabled={index === total - 1}
          onClick={() => move(index + 1)}
        >
          {horizontal ? "→" : "↓"}
        </button>
        {/* Lists of a fixed size (the steps, the figures) can only be reordered */}
        {!item.fixed && item.duplicable && (
          <button
            type="button"
            disabled={total >= item.max}
            title={total >= item.max ? `Máximo ${item.max}` : undefined}
            onClick={() => p.duplicateItem(docId, list, index)}
          >
            Duplicar
          </button>
        )}
        {item.hideable && (
          <button
            type="button"
            title={
              item.hidden
                ? "Volver a mostrarlo en el sitio"
                : "No sale en el sitio, pero no se borra"
            }
            onClick={() =>
              p.setValue(
                docId,
                `${list}.${index}.visible`,
                item.hidden ? undefined : false,
              )
            }
          >
            {item.hidden ? "Mostrar" : "Ocultar"}
          </button>
        )}
        {!item.fixed && (
          <button
            type="button"
            disabled={total <= Math.max(item.min, 1)}
            title={total <= item.min ? `Mínimo ${item.min}` : undefined}
            onClick={() => {
              if (isFixed) setPinned(null);
              p.removeItem(docId, list, index);
            }}
          >
            Quitar
          </button>
        )}
      </div>
    </>
  );
}
