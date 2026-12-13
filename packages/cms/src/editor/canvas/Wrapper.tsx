/**
 * Wrapper of each section in the canvas: hovering marks it, a click selects it, and it shows its bar
 * (drag, move up, move down, show or hide, duplicate and delete). Sections fixed on their page (the
 * form, for example) are not duplicated or deleted. Between sections, «Agregar sección» opens the catalog.
 */
import { Component, useContext, type ReactNode } from "react";
import { config } from "../config.ts";
import type { Page, Section } from "../model.ts";
import {
  elementOf,
  isRemovable,
  optionalParts,
  variantOf,
} from "../sections.ts";
import { announce, focusField } from "./announce.ts";
import { CanvasContext } from "./context.ts";

const SECTION_NAME = (type: string) => config().sections.names[type];

const bridge = () => window.parent.editor!;

/**
 * If a section cannot be painted (for example, with a half-filled field), a notice shows in its place
 * and the page goes on. When the section changes (undo, a fix), it tries again.
 */
class Fallback extends Component<
  { section: unknown; name: string; children: ReactNode },
  { error: boolean; section: unknown }
> {
  state = { error: false, section: this.props.section };
  static getDerivedStateFromError() {
    return { error: true };
  }
  static getDerivedStateFromProps(
    p: { section: unknown },
    s: { error: boolean; section: unknown },
  ) {
    return p.section !== s.section
      ? { error: false, section: p.section }
      : null;
  }
  render() {
    return this.state.error ? (
      <div className="ed-render-error" role="alert">
        «{this.props.name}» no se puede mostrar así: revisa sus campos en
        Ajustes o deshaz el último cambio.
      </div>
    ) : (
      this.props.children
    );
  }
}

function Insert({
  docId,
  index,
  above,
}: {
  docId: string;
  index: number;
  above?: boolean;
}) {
  const { openGallery } = useContext(CanvasContext);
  return (
    <div className={above ? "ed-insert ed-insert-top" : "ed-insert"}>
      <button type="button" onClick={() => openGallery(docId, index)}>
        ⊕ Agregar sección
      </button>
    </div>
  );
}

export function SectionWrapper({
  docId,
  section,
  index,
  children,
}: {
  docId: string;
  section: Section;
  index: number;
  children: ReactNode;
}) {
  const p = bridge();
  const ctx = useContext(CanvasContext);
  const sel = p.selection();
  const active =
    !!sel && "index" in sel && sel.docId === docId && sel.index === index;
  const total = (p.documents()[docId] as Page).secciones.length;
  const removable = isRemovable(section.tipo);
  const base = `secciones.${index}`;
  const errors = p
    .errors(docId)
    .filter((e) => e.ruta === base || e.ruta.startsWith(`${base}.`)).length;
  const destination =
    ctx.destination?.docId === docId && ctx.destination.index === index
      ? ctx.destination.side
      : null;

  const name = SECTION_NAME(section.tipo);
  // Optional parts the section does not have: they are added from the canvas
  const missing = active
    ? optionalParts(
        section.tipo,
        variantOf(section),
        p.fullExample(section.tipo, variantOf(section)),
      ).filter(
        (o) => (section as Record<string, unknown>)[o.field] === undefined,
      )
    : [];
  const sel$ = (i: number) => `[data-ed-section="${docId}|${i}"]`;
  /** Moves the section and leaves the focus where it was (the same button or the section), in its new place. */
  const moveTo = (a: number, button?: string) => {
    if (a < 0 || a >= total) return;
    p.move(docId, index, a);
    announce(`${name}: posición ${a + 1} de ${total}`);
    focusField(
      button ? `${sel$(a)} > .ed-bar [aria-label="${button}"]` : sel$(a),
      sel$(a),
    );
  };
  /** Moves an element of a list (card, question, step…) with the keyboard. */
  const moveItem = (item: HTMLElement, step: number) => {
    const [doc, list] = (item.dataset.edList ?? "").split("|");
    const i = Number(item.dataset.edIndex);
    const n = (p.value(doc, list) as unknown[]).length;
    const a = i + step;
    if (a < 0 || a >= n) return;
    p.moveItem(doc, list, i, a);
    announce(`Elemento movido a la posición ${a + 1} de ${n}`);
    const s = `[data-ed-list="${item.dataset.edList}"][data-ed-index="${a}"]`;
    focusField(`${s} .ed-text`, s);
  };

  const drop = () => {
    const a = ctx.dragging;
    const d = ctx.destination;
    ctx.setDragging(null);
    ctx.setDestination(null);
    if (!a || !d || a.docId !== d.docId) return;
    let toward = d.side === "before" ? d.index : d.index + 1;
    if (a.index < toward) toward--;
    if (toward !== a.index) p.move(docId, a.index, toward);
  };

  const BAR = (
    <div
      className="ed-bar"
      role="toolbar"
      aria-label={SECTION_NAME(section.tipo)}
    >
      <span
        className="ed-handle"
        draggable
        aria-hidden
        title="Arrastrar para mover (con el teclado: Alt + ↑ ↓)"
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(index));
          ctx.setDragging({ docId, index });
        }}
        onDragEnd={() => {
          ctx.setDragging(null);
          ctx.setDestination(null);
        }}
      >
        ⠿
      </span>
      <span className="ed-name">{SECTION_NAME(section.tipo)}</span>
      <button
        type="button"
        title="Subir"
        aria-label="Subir sección"
        disabled={index === 0}
        onClick={() => moveTo(index - 1, "Subir sección")}
      >
        ↑
      </button>
      <button
        type="button"
        title="Bajar"
        aria-label="Bajar sección"
        disabled={index === total - 1}
        onClick={() => moveTo(index + 1, "Bajar sección")}
      >
        ↓
      </button>
      <button
        type="button"
        onClick={() => {
          p.toggleVisible(docId, index);
          announce(
            section.visible
              ? `${name} oculta en el sitio`
              : `${name} visible en el sitio`,
          );
        }}
      >
        {section.visible ? "Ocultar" : "Mostrar"}
      </button>
      {!removable && (
        <span
          className="ed-fixed"
          title="Es propia de esta página: se mueve y se oculta, pero no se duplica ni se borra"
        >
          Sección fija
        </span>
      )}
      {removable && (
        <>
          <button type="button" onClick={() => p.duplicate(docId, index)}>
            Duplicar
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                confirm(
                  `¿Borrar la sección «${SECTION_NAME(section.tipo)}»? Puedes deshacerlo con Ctrl + Z.`,
                )
              ) {
                p.remove(docId, index);
                announce(`${name} borrada`);
                focusField(sel$(Math.max(index - 1, 0)));
              }
            }}
          >
            Borrar
          </button>
        </>
      )}
    </div>
  );

  return (
    <div
      className={[
        "ed-section",
        active && "ed-active",
        !section.visible && "ed-hidden",
        destination && `ed-drop-${destination}`,
        errors && "ed-has-error",
      ]
        .filter(Boolean)
        .join(" ")}
      data-ed-section={`${docId}|${index}`}
      tabIndex={0}
      role="group"
      aria-label={`${name}, sección ${index + 1} de ${total}${section.visible ? "" : ", oculta en el sitio"}`}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onMouseDown={(ev) => {
        // A click on an element (a card, a button) chooses it: the aside shows only its fields
        const t = ev.target as HTMLElement;
        const text = t.closest<HTMLElement>("[data-ed-path]")?.dataset.edPath;
        const item = t.closest<HTMLElement>("[data-ed-list]");
        const prefix = `${docId}|${base}.`;
        const element = text?.startsWith(prefix)
          ? elementOf(text.slice(prefix.length))
          : item?.dataset.edList?.startsWith(prefix)
            ? `${item.dataset.edList.slice(prefix.length)}.${item.dataset.edIndex}`
            : null;
        const current =
          active && sel && "index" in sel ? sel.element : undefined;
        if (!active || (element ?? undefined) !== current)
          p.select(element ? { docId, index, element } : { docId, index });
      }}
      onFocus={() => {
        if (!active) p.select({ docId, index });
      }}
      onKeyDown={(e) => {
        // Alt + arrows: inside an element of a list it moves that element; otherwise, the section
        if (!e.altKey || !e.key.startsWith("Arrow")) return;
        const t = e.target as HTMLElement;
        if (t.isContentEditable) return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
        const item = t.closest<HTMLElement>("[data-ed-list]");
        if (item && e.currentTarget.contains(item)) moveItem(item, step);
        else if (e.key === "ArrowUp" || e.key === "ArrowDown")
          moveTo(index + step);
      }}
      onDragOver={(e) => {
        if (!ctx.dragging || ctx.dragging.docId !== docId) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const side = e.clientY < r.top + r.height / 2 ? "before" : "after";
        if (ctx.destination?.index !== index || ctx.destination.side !== side)
          ctx.setDestination({ docId, index, side });
      }}
      onDrop={(e) => {
        e.preventDefault();
        drop();
      }}
    >
      {index === 0 && <Insert docId={docId} index={0} above />}
      {/* The bar goes before the content: Tab reaches it on entering the section */}
      {BAR}
      <Fallback section={section} name={name}>
        {children}
      </Fallback>
      {active && missing.length > 0 && (
        <div className="ed-parts">
          {missing.map((o) => (
            <button
              key={o.field}
              type="button"
              onClick={() => {
                p.setValue(
                  docId,
                  `${base}.${o.field}`,
                  structuredClone(o.value),
                );
                announce(`${o.name} agregado`);
              }}
            >
              ＋ Agregar {o.name.toLowerCase()}
            </button>
          ))}
        </div>
      )}
      {errors > 0 && (
        <span className="ed-errors">
          {errors === 1
            ? "1 campo por corregir"
            : `${errors} campos por corregir`}
        </span>
      )}
      {!section.visible && (
        <div className="ed-veil" aria-hidden>
          <span>Oculta en el sitio</span>
        </div>
      )}
      <Insert docId={docId} index={index + 1} />
    </div>
  );
}
