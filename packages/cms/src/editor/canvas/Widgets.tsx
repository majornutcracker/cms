/**
 * Widgets of the header and the footer in the canvas, like the elements of a section: hovering marks
 * them; a click (or the keyboard focus) chooses them and their settings open in the side panel. Those
 * that are part of a list (menu buttons, legal links, a brand's navigation) have the same bar as the
 * elements of the sections: move, duplicate and remove.
 */
import { useEffect, useState } from "react";
import { listOf, widgetName } from "../widgets.ts";
import { announce } from "./announce.ts";

const bridge = () => window.parent.editor!;

type Mark = {
  docId: string;
  path: string;
  type: string;
  box: DOMRect;
  /** Some other button of the list is on the same row: arrows ← → (otherwise ↑ ↓) */
  horizontal: boolean;
};

function readMark(el: HTMLElement): Mark {
  const [docId, path] = (el.dataset.edWidget ?? "").split("|");
  const box = el.getBoundingClientRect();
  const siblings = [...(el.parentElement?.children ?? [])].filter(
    (h) =>
      (h as HTMLElement).dataset?.edWidget &&
      h.getBoundingClientRect().width > 0,
  );
  const tops = siblings.map((h) => {
    const r = h.getBoundingClientRect();
    return r.top + r.height / 2;
  });
  return {
    docId,
    path,
    type: el.dataset.edType ?? "",
    box,
    horizontal:
      siblings.length < 2 ||
      tops.some((a, i) => tops.some((b, j) => i !== j && Math.abs(a - b) < 12)),
  };
}

/** The selected widget, looked up on the page (the first visible one: the menu repeats in the footer) */
function search(docId: string, path: string) {
  const all = [
    ...document.querySelectorAll<HTMLElement>(
      `[data-ed-widget="${docId}|${path}"]`,
    ),
  ];
  return all.find((el) => el.getBoundingClientRect().width > 0) ?? null;
}

export function WidgetControls() {
  const [over, setOver] = useState<Mark | null>(null);
  const [, setRevision] = useState(0);

  useEffect(() => {
    const p = bridge();
    const choose = (e: Event) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-ed-widget]");
      if (!el) return;
      const { docId, path, type } = readMark(el);
      const s = p.selection();
      if (!(s && "widget" in s && s.docId === docId && s.widget === path))
        p.select({ docId, widget: path, type });
    };
    const move = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest(".ed-widget-bar")) return;
      const el = t.closest<HTMLElement>("[data-ed-widget]");
      setOver(el ? readMark(el) : null);
    };
    const refresh = () => setRevision((r) => r + 1);
    document.addEventListener("mousedown", choose, true);
    document.addEventListener("focusin", choose);
    document.addEventListener("mouseover", move);
    addEventListener("scroll", refresh, true);
    addEventListener("resize", refresh);
    const unsubscribe = p.subscribe(() =>
      requestAnimationFrame(() => {
        setOver(null);
        refresh();
      }),
    );
    return () => {
      document.removeEventListener("mousedown", choose, true);
      document.removeEventListener("focusin", choose);
      document.removeEventListener("mouseover", move);
      removeEventListener("scroll", refresh, true);
      removeEventListener("resize", refresh);
      unsubscribe();
    };
  }, []);

  const p = bridge();
  const s = p.selection();
  const chosen = s && "widget" in s ? search(s.docId, s.widget) : null;
  const chosenBrand = chosen ? readMark(chosen) : null;
  const item = chosenBrand ? listOf(chosenBrand.path) : null;
  const total = item
    ? ((p.value(chosenBrand!.docId, item.list) as unknown[]) ?? []).length
    : 0;
  const lim = item ? p.limits(chosenBrand!.docId, item.list) : null;

  const move = (a: number) => {
    if (!item || !chosenBrand) return;
    p.moveItem(chosenBrand.docId, item.list, item.index, a);
    p.select({
      docId: chosenBrand.docId,
      widget: `${item.list}.${a}`,
      type: item.type,
    });
  };

  return (
    <>
      {over && (
        <div
          className="ed-widget-frame"
          aria-hidden
          style={{
            top: over.box.top,
            left: over.box.left,
            width: over.box.width,
            height: over.box.height,
          }}
        />
      )}
      {chosenBrand && (
        <>
          <div
            className="ed-widget-frame ed-widget-selected"
            aria-hidden
            style={{
              top: chosenBrand.box.top,
              left: chosenBrand.box.left,
              width: chosenBrand.box.width,
              height: chosenBrand.box.height,
            }}
          />
          {item && (
            <div
              className="ed-widget-bar"
              role="toolbar"
              aria-label={`${widgetName(chosenBrand.type) ?? "Botón"}`}
              style={{
                // Above the button; if there is no room, below
                top:
                  chosenBrand.box.top - 32 >= 4
                    ? chosenBrand.box.top - 32
                    : chosenBrand.box.bottom + 2,
                left: chosenBrand.box.left,
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Mover antes"
                title="Mover antes"
                disabled={item.index === 0}
                onClick={() => move(item.index - 1)}
              >
                {chosenBrand.horizontal ? "←" : "↑"}
              </button>
              <button
                type="button"
                aria-label="Mover después"
                title="Mover después"
                disabled={item.index === total - 1}
                onClick={() => move(item.index + 1)}
              >
                {chosenBrand.horizontal ? "→" : "↓"}
              </button>
              <button
                type="button"
                disabled={!lim || total >= lim.max}
                title={
                  lim && total >= lim.max ? `Máximo ${lim.max}` : undefined
                }
                onClick={() => {
                  p.duplicateItem(chosenBrand.docId, item.list, item.index);
                  p.select({
                    docId: chosenBrand.docId,
                    widget: `${item.list}.${item.index + 1}`,
                    type: item.type,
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
                  p.removeItem(chosenBrand.docId, item.list, item.index);
                  p.select(null);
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
