/**
 * Editable text of the canvas: a click opens it for typing on top, in the same place and with the same
 * style. While typing, the text shows as it is saved: `**palabra**` marks the highlight. Enter (or
 * leaving the text) saves; Escape discards. In texts with paragraphs, Enter is a line break.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { plainText as textoPlano } from "../../schema/text.ts";
import { variablesIn as variablesEn } from "../../schema/variables.ts";
import { config } from "../config.ts";
import type { Page as Pagina } from "../model.ts";

const puente = () => window.parent.editor!;

/** Documents seen on every page: the header, the footer and the shared info. */
const GLOBALES = () =>
  new Set(
    config()
      .documents.filter((d) => d.kind === "layout" || d.kind === "general")
      .map((d) => d.id),
  );

/**
 * Is the text from a hidden part of its section (`ocultos`: the eyebrow, the button…)? In the canvas
 * it is still shown and edited, dimmed; on the site it does not show.
 */
function parteOculta(docId: string, ruta: string) {
  const m = /^secciones\.(\d+)\.(.+)$/.exec(ruta);
  if (!m) return false;
  const s = (puente().documentos()[docId] as Pagina | undefined)?.secciones?.[
    Number(m[1])
  ];
  return (s?.ocultos ?? []).some((c) => m[2] === c || m[2].startsWith(`${c}.`));
}

/** Position in the saved text matching `n` characters of the painted text (skips the `**`). */
function posicionCruda(crudo: string, n: number) {
  let i = 0;
  let vistos = 0;
  while (i < crudo.length && vistos < n) {
    if (crudo.startsWith("**", i)) i += 2;
    else {
      i++;
      vistos++;
    }
  }
  return i;
}

/** How many characters of the painted text come before the point that was clicked. */
function caracteresAntes(el: HTMLElement, e: MouseEvent) {
  const punto = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (!punto || !el.contains(punto.startContainer)) return null;
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEnd(punto.startContainer, punto.startOffset);
  return r.toString().length;
}

export function EditableText({
  docId,
  ruta,
  bloque,
  children,
}: {
  docId: string;
  ruta: string;
  bloque?: boolean;
  children: ReactNode;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const editando = cursor !== null;
  // Inside a <button> (the FAQ) the browser does not let anyone type: the field floats on top
  const [flotante, setFlotante] = useState<CSSProperties | null>(null);
  const flotanteRef = useRef(false);
  flotanteRef.current = !!flotante;
  const ref = useRef<HTMLElement>(null);
  const vista = useRef<HTMLElement>(null);
  /**
   * Where the text is: loose (it is its own control, with Tab), inside a link or a button (no other
   * control is nested: it opens from that link or button with F2, or Enter on a link) or in content
   * hidden from screen readers, like the copies of the ribbon (it does not get the focus).
   */
  const [modo, setModo] = useState<"propio" | "anidado" | "oculto">("propio");
  const controlDe = (el: HTMLElement | null) =>
    el?.parentElement?.closest<HTMLElement>("a, button") ?? null;
  // On closing with the keyboard, the focus goes back to the text (otherwise it would be lost when the element changes)
  const volverFoco = useRef(false);
  useLayoutEffect(() => {
    if (cursor === null && volverFoco.current) {
      volverFoco.current = false;
      (controlDe(vista.current) ?? vista.current)?.focus();
    }
  }, [cursor]);
  // It closes only once: Enter or Escape unmount the field, and the blur that comes afterwards does not count
  const abierto = useRef(false);
  const global = GLOBALES().has(docId) || undefined;
  const oculta = parteOculta(docId, ruta) || undefined;
  // An empty text would have nowhere to click: a notice as wide as a word shows
  const vacio = !String(puente().valor(docId, ruta) ?? "").trim();
  const Etiqueta = bloque ? "div" : "span";
  const errores = puente()
    .errores(docId)
    .filter((e) => e.ruta === ruta)
    .map((e) => e.mensaje);
  const error = errores.length ? errores.join(" · ") : undefined;
  // A «38 / 70» counter while typing: it warns before the limit instead of cutting the text
  const [contador, setContador] = useState<{
    n: number;
    max: number;
    top: number;
    left: number;
    /** Shared-info variables the text uses, with their value */
    variables: string;
  } | null>(null);
  const contar = (el: HTMLElement) => {
    const max = puente().limites(docId, ruta).largo;
    if (!max) return;
    const m = el.getBoundingClientRect();
    const valores = puente().variables();
    const variables = [...new Set(variablesEn(el.innerText))]
      .map((k) => (k in valores ? `${k}: ${valores[k]}` : `{${k}} no existe`))
      .join(" · ");
    setContador({
      variables,
      // Like the schema: counted without the formatting marks
      n: textoPlano(el.innerText.replace(/\n+$/, "")).length,
      max,
      top: m.bottom + 6,
      left: m.left,
    });
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (cursor === null || !el) return;
    const valor = String(puente().valor(docId, ruta) ?? "");
    abierto.current = true;
    el.textContent = valor;
    el.focus();
    const nodo = el.firstChild ?? el;
    const r = document.createRange();
    r.setStart(nodo, Math.min(cursor, valor.length));
    r.collapse(true);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(r);
    contar(el);
    // Only on opening: while typing, the text belongs to the browser
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando]);

  /** Inside a <button> the field floats on top of the text, with its same typography. */
  const flotarSiHaceFalta = (el: HTMLElement) => {
    if (!el.closest("button")) return;
    const m = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    setFlotante({
      position: "fixed",
      top: m.top,
      left: m.left,
      width: Math.max(m.width, 160),
      minHeight: m.height,
      zIndex: 250,
      font: c.font,
      letterSpacing: c.letterSpacing,
      color: c.color,
      textAlign: c.textAlign as CSSProperties["textAlign"],
      background: "#fff",
    });
  };

  // While typing, the counter (and the floating field) follow the text on scroll
  useEffect(() => {
    if (!editando) return;
    const seguir = () => {
      if (ref.current) contar(ref.current);
      if (flotanteRef.current && vista.current)
        flotarSiHaceFalta(vista.current);
    };
    addEventListener("scroll", seguir, true);
    addEventListener("resize", seguir);
    return () => {
      removeEventListener("scroll", seguir, true);
      removeEventListener("resize", seguir);
    };
    // contar and flotarSiHaceFalta read refs: subscribing on opening is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando]);

  useLayoutEffect(() => {
    const el = vista.current;
    if (!el) return;
    if (el.closest('[aria-hidden="true"]')) return setModo("oculto");
    const control = controlDe(el);
    if (!control) return setModo("propio");
    setModo("anidado");
    const abrir = (e: KeyboardEvent) => {
      if (e.target !== control) return;
      if (e.key !== "F2" && !(e.key === "Enter" && control.tagName === "A"))
        return;
      e.preventDefault();
      e.stopPropagation();
      flotarSiHaceFalta(el);
      setCursor(String(puente().valor(docId, ruta) ?? "").length);
    };
    control.addEventListener("keydown", abrir);
    return () => control.removeEventListener("keydown", abrir);
  }, [editando, docId, ruta]);

  const cerrar = (guardar: boolean) => {
    if (!abierto.current) return;
    abierto.current = false;
    const el = ref.current;
    if (guardar && el) {
      const valor = el.innerText.replace(/\u00a0/g, " ").replace(/\n+$/, "");
      if (valor !== puente().valor(docId, ruta))
        puente().fijar(docId, ruta, valor);
    }
    setCursor(null);
    setFlotante(null);
    setContador(null);
  };

  if (editando) {
    const campo = (
      <Etiqueta
        key="editando"
        ref={ref as never}
        className={
          bloque ? "ed-texto ed-bloque ed-editando" : "ed-texto ed-editando"
        }
        data-global={global}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={bloque || undefined}
        spellCheck
        onBlur={() => cerrar(true)}
        onInput={(e) => contar(e.currentTarget)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            volverFoco.current = true;
            cerrar(false);
          } else if (e.key === "Enter" && !bloque && !e.shiftKey) {
            e.preventDefault();
            volverFoco.current = true;
            cerrar(true);
          }
        }}
        style={flotante ?? undefined}
      />
    );
    const cuenta =
      contador &&
      createPortal(
        <span
          className="ed-contador"
          data-pasado={contador.n > contador.max || undefined}
          data-cerca={contador.n > contador.max * 0.9 || undefined}
          style={{ top: contador.top, left: contador.left }}
          aria-live="polite"
        >
          {contador.n} / {contador.max}
          {contador.variables && ` · ${contador.variables}`}
        </span>,
        document.body,
      );
    if (!flotante)
      return (
        <>
          {campo}
          {cuenta}
        </>
      );
    return (
      <>
        <Etiqueta
          key="vista"
          ref={vista as never}
          className="ed-texto ed-tapado"
          aria-hidden
        >
          {children}
        </Etiqueta>
        {createPortal(campo, document.body)}
        {cuenta}
      </>
    );
  }

  return (
    <Etiqueta
      key="vista"
      ref={vista as never}
      tabIndex={modo === "propio" ? 0 : undefined}
      // A block with paragraphs may hold links: as a group (a button cannot contain controls)
      role={modo !== "propio" ? undefined : bloque ? "group" : "button"}
      aria-roledescription={modo === "propio" ? "texto editable" : undefined}
      aria-invalid={error ? true : undefined}
      onKeyDown={(e) => {
        // Enter, space or F2 open the text for typing, with the cursor at the end
        if (e.key !== "Enter" && e.key !== " " && e.key !== "F2") return;
        e.preventDefault();
        e.stopPropagation();
        flotarSiHaceFalta(e.currentTarget);
        setCursor(String(puente().valor(docId, ruta) ?? "").length);
      }}
      className={bloque ? "ed-texto ed-bloque" : "ed-texto"}
      data-global={global}
      data-ed-parte-oculta={oculta}
      data-ed-ruta={`${docId}|${ruta}`}
      data-error={error}
      title={
        error ??
        (modo === "anidado"
          ? "Clic para escribir (con el teclado: F2)"
          : "Clic para escribir")
      }
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const crudo = String(puente().valor(docId, ruta) ?? "");
        const antes = caracteresAntes(e.currentTarget, e);
        flotarSiHaceFalta(e.currentTarget);
        setCursor(antes === null ? crudo.length : posicionCruda(crudo, antes));
      }}
    >
      {vacio ? <span className="ed-vacio">Escribe aquí</span> : children}
    </Etiqueta>
  );
}
