/**
 * Wrapper of each section in the canvas: hovering marks it, a click selects it, and it shows its bar
 * (drag, move up, move down, show or hide, duplicate and delete). Sections fixed on their page (the
 * form, for example) are not duplicated or deleted. Between sections, «Agregar sección» opens the catalog.
 */
import { Component, useContext, type ReactNode } from "react";
import { config } from "../config.ts";
import type { Page as Pagina, Section as Seccion } from "../model.ts";
import {
  elementOf,
  isRemovable,
  optionalParts,
  variantOf,
} from "../sections.ts";
import { announce, focusField } from "./announce.ts";
import { CanvasContext } from "./context.ts";

const NOMBRE_SECCION = (tipo: string) => config().sections.names[tipo];

const puente = () => window.parent.editor!;

/**
 * If a section cannot be painted (for example, with a half-filled field), a notice shows in its place
 * and the page goes on. When the section changes (undo, a fix), it tries again.
 */
class Respaldo extends Component<
  { seccion: unknown; nombre: string; children: ReactNode },
  { error: boolean; seccion: unknown }
> {
  state = { error: false, seccion: this.props.seccion };
  static getDerivedStateFromError() {
    return { error: true };
  }
  static getDerivedStateFromProps(
    p: { seccion: unknown },
    s: { error: boolean; seccion: unknown },
  ) {
    return p.seccion !== s.seccion
      ? { error: false, seccion: p.seccion }
      : null;
  }
  render() {
    return this.state.error ? (
      <div className="ed-sin-pintar" role="alert">
        «{this.props.nombre}» no se puede mostrar así: revisa sus campos en
        Ajustes o deshaz el último cambio.
      </div>
    ) : (
      this.props.children
    );
  }
}

function Insertar({
  docId,
  indice,
  arriba,
}: {
  docId: string;
  indice: number;
  arriba?: boolean;
}) {
  const { abrirGaleria } = useContext(CanvasContext);
  return (
    <div className={arriba ? "ed-insertar ed-insertar-arriba" : "ed-insertar"}>
      <button type="button" onClick={() => abrirGaleria(docId, indice)}>
        ⊕ Agregar sección
      </button>
    </div>
  );
}

export function SectionWrapper({
  docId,
  seccion,
  indice,
  children,
}: {
  docId: string;
  seccion: Seccion;
  indice: number;
  children: ReactNode;
}) {
  const p = puente();
  const ctx = useContext(CanvasContext);
  const sel = p.seleccion();
  const activa =
    !!sel && "indice" in sel && sel.docId === docId && sel.indice === indice;
  const total = (p.documentos()[docId] as Pagina).secciones.length;
  const borrable = isRemovable(seccion.tipo);
  const base = `secciones.${indice}`;
  const errores = p
    .errores(docId)
    .filter((e) => e.ruta === base || e.ruta.startsWith(`${base}.`)).length;
  const destino =
    ctx.destino?.docId === docId && ctx.destino.indice === indice
      ? ctx.destino.lado
      : null;

  const nombre = NOMBRE_SECCION(seccion.tipo);
  // Optional parts the section does not have: they are added from the canvas
  const faltan = activa
    ? optionalParts(
        seccion.tipo,
        variantOf(seccion),
        p.ejemploCompleto(seccion.tipo, variantOf(seccion)),
      ).filter(
        (o) => (seccion as Record<string, unknown>)[o.campo] === undefined,
      )
    : [];
  const sel$ = (i: number) => `[data-ed-seccion="${docId}|${i}"]`;
  /** Moves the section and leaves the focus where it was (the same button or the section), in its new place. */
  const moverA = (a: number, boton?: string) => {
    if (a < 0 || a >= total) return;
    p.mover(docId, indice, a);
    announce(`${nombre}: posición ${a + 1} de ${total}`);
    focusField(
      boton ? `${sel$(a)} > .ed-barra [aria-label="${boton}"]` : sel$(a),
      sel$(a),
    );
  };
  /** Moves an element of a list (card, question, step…) with the keyboard. */
  const moverItem = (item: HTMLElement, paso: number) => {
    const [doc, lista] = (item.dataset.edLista ?? "").split("|");
    const i = Number(item.dataset.edIndice);
    const n = (p.valor(doc, lista) as unknown[]).length;
    const a = i + paso;
    if (a < 0 || a >= n) return;
    p.moverItem(doc, lista, i, a);
    announce(`Elemento movido a la posición ${a + 1} de ${n}`);
    const s = `[data-ed-lista="${item.dataset.edLista}"][data-ed-indice="${a}"]`;
    focusField(`${s} .ed-texto`, s);
  };

  const soltar = () => {
    const a = ctx.arrastrando;
    const d = ctx.destino;
    ctx.setArrastrando(null);
    ctx.setDestino(null);
    if (!a || !d || a.docId !== d.docId) return;
    let hacia = d.lado === "antes" ? d.indice : d.indice + 1;
    if (a.indice < hacia) hacia--;
    if (hacia !== a.indice) p.mover(docId, a.indice, hacia);
  };

  const BARRA = (
    <div
      className="ed-barra"
      role="toolbar"
      aria-label={NOMBRE_SECCION(seccion.tipo)}
    >
      <span
        className="ed-asa"
        draggable
        aria-hidden
        title="Arrastrar para mover (con el teclado: Alt + ↑ ↓)"
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(indice));
          ctx.setArrastrando({ docId, indice });
        }}
        onDragEnd={() => {
          ctx.setArrastrando(null);
          ctx.setDestino(null);
        }}
      >
        ⠿
      </span>
      <span className="ed-nombre">{NOMBRE_SECCION(seccion.tipo)}</span>
      <button
        type="button"
        title="Subir"
        aria-label="Subir sección"
        disabled={indice === 0}
        onClick={() => moverA(indice - 1, "Subir sección")}
      >
        ↑
      </button>
      <button
        type="button"
        title="Bajar"
        aria-label="Bajar sección"
        disabled={indice === total - 1}
        onClick={() => moverA(indice + 1, "Bajar sección")}
      >
        ↓
      </button>
      <button
        type="button"
        onClick={() => {
          p.alternarVisible(docId, indice);
          announce(
            seccion.visible
              ? `${nombre} oculta en el sitio`
              : `${nombre} visible en el sitio`,
          );
        }}
      >
        {seccion.visible ? "Ocultar" : "Mostrar"}
      </button>
      {!borrable && (
        <span
          className="ed-fija"
          title="Es propia de esta página: se mueve y se oculta, pero no se duplica ni se borra"
        >
          Sección fija
        </span>
      )}
      {borrable && (
        <>
          <button type="button" onClick={() => p.duplicar(docId, indice)}>
            Duplicar
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                confirm(
                  `¿Borrar la sección «${NOMBRE_SECCION(seccion.tipo)}»? Puedes deshacerlo con Ctrl + Z.`,
                )
              ) {
                p.borrar(docId, indice);
                announce(`${nombre} borrada`);
                focusField(sel$(Math.max(indice - 1, 0)));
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
        "ed-seccion",
        activa && "ed-activa",
        !seccion.visible && "ed-oculta",
        destino && `ed-destino-${destino}`,
        errores && "ed-con-error",
      ]
        .filter(Boolean)
        .join(" ")}
      data-ed-seccion={`${docId}|${indice}`}
      tabIndex={0}
      role="group"
      aria-label={`${nombre}, sección ${indice + 1} de ${total}${seccion.visible ? "" : ", oculta en el sitio"}`}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onMouseDown={(ev) => {
        // A click on an element (a card, a button) chooses it: the aside shows only its fields
        const t = ev.target as HTMLElement;
        const texto = t.closest<HTMLElement>("[data-ed-ruta]")?.dataset.edRuta;
        const item = t.closest<HTMLElement>("[data-ed-lista]");
        const prefijo = `${docId}|${base}.`;
        const elemento = texto?.startsWith(prefijo)
          ? elementOf(texto.slice(prefijo.length))
          : item?.dataset.edLista?.startsWith(prefijo)
            ? `${item.dataset.edLista.slice(prefijo.length)}.${item.dataset.edIndice}`
            : null;
        const actual =
          activa && sel && "indice" in sel ? sel.elemento : undefined;
        if (!activa || (elemento ?? undefined) !== actual)
          p.seleccionar(
            elemento ? { docId, indice, elemento } : { docId, indice },
          );
      }}
      onFocus={() => {
        if (!activa) p.seleccionar({ docId, indice });
      }}
      onKeyDown={(e) => {
        // Alt + arrows: inside an element of a list it moves that element; otherwise, the section
        if (!e.altKey || !e.key.startsWith("Arrow")) return;
        const t = e.target as HTMLElement;
        if (t.isContentEditable) return;
        e.preventDefault();
        e.stopPropagation();
        const paso = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
        const item = t.closest<HTMLElement>("[data-ed-lista]");
        if (item && e.currentTarget.contains(item)) moverItem(item, paso);
        else if (e.key === "ArrowUp" || e.key === "ArrowDown")
          moverA(indice + paso);
      }}
      onDragOver={(e) => {
        if (!ctx.arrastrando || ctx.arrastrando.docId !== docId) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const lado = e.clientY < r.top + r.height / 2 ? "antes" : "despues";
        if (ctx.destino?.indice !== indice || ctx.destino.lado !== lado)
          ctx.setDestino({ docId, indice, lado });
      }}
      onDrop={(e) => {
        e.preventDefault();
        soltar();
      }}
    >
      {indice === 0 && <Insertar docId={docId} indice={0} arriba />}
      {/* The bar goes before the content: Tab reaches it on entering the section */}
      {BARRA}
      <Respaldo seccion={seccion} nombre={nombre}>
        {children}
      </Respaldo>
      {activa && faltan.length > 0 && (
        <div className="ed-partes">
          {faltan.map((o) => (
            <button
              key={o.campo}
              type="button"
              onClick={() => {
                p.fijar(docId, `${base}.${o.campo}`, structuredClone(o.valor));
                announce(`${o.nombre} agregado`);
              }}
            >
              ＋ Agregar {o.nombre.toLowerCase()}
            </button>
          ))}
        </div>
      )}
      {errores > 0 && (
        <span className="ed-errores">
          {errores === 1
            ? "1 campo por corregir"
            : `${errores} campos por corregir`}
        </span>
      )}
      {!seccion.visible && (
        <div className="ed-velo" aria-hidden>
          <span>Oculta en el sitio</span>
        </div>
      )}
      <Insertar docId={docId} indice={indice + 1} />
    </div>
  );
}
