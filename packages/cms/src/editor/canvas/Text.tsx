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
import { plainText } from "../../schema/text.ts";
import { variablesIn } from "../../schema/variables.ts";
import { config } from "../config.ts";
import type { Page } from "../model.ts";

const bridge = () => window.parent.editor!;

/** Documents seen on every page: the header, the footer and the shared info. */
const GLOBALS = () =>
  new Set(
    config()
      .documents.filter((d) => d.kind === "layout" || d.kind === "general")
      .map((d) => d.id),
  );

/**
 * Is the text from a hidden part of its section (`ocultos`: the eyebrow, the button…)? In the canvas
 * it is still shown and edited, dimmed; on the site it does not show.
 */
function hiddenPart(docId: string, path: string) {
  const m = /^secciones\.(\d+)\.(.+)$/.exec(path);
  if (!m) return false;
  const s = (bridge().documents()[docId] as Page | undefined)?.secciones?.[
    Number(m[1])
  ];
  return (s?.ocultos ?? []).some((c) => m[2] === c || m[2].startsWith(`${c}.`));
}

/** Position in the saved text matching `n` characters of the painted text (skips the `**`). */
function rawPosition(raw: string, n: number) {
  let i = 0;
  let seen = 0;
  while (i < raw.length && seen < n) {
    if (raw.startsWith("**", i)) i += 2;
    else {
      i++;
      seen++;
    }
  }
  return i;
}

/** How many characters of the painted text come before the point that was clicked. */
function charactersBefore(el: HTMLElement, e: MouseEvent) {
  const dot = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (!dot || !el.contains(dot.startContainer)) return null;
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEnd(dot.startContainer, dot.startOffset);
  return r.toString().length;
}

export function EditableText({
  docId,
  path,
  block,
  children,
}: {
  docId: string;
  path: string;
  block?: boolean;
  children: ReactNode;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const editing = cursor !== null;
  // Inside a <button> (the FAQ) the browser does not let anyone type: the field floats on top
  const [floating, setFloating] = useState<CSSProperties | null>(null);
  const floatingRef = useRef(false);
  // For the listeners below, updated once React commits (never during the render)
  useLayoutEffect(() => {
    floatingRef.current = !!floating;
  });
  const ref = useRef<HTMLElement>(null);
  const view = useRef<HTMLElement>(null);
  /**
   * Where the text is: loose (it is its own control, with Tab), inside a link or a button (no other
   * control is nested: it opens from that link or button with F2, or Enter on a link) or in content
   * hidden from screen readers, like the copies of the ribbon (it does not get the focus).
   */
  const [mode, setMode] = useState<"propio" | "anidado" | "oculto">("propio");
  const controlOf = (el: HTMLElement | null) =>
    el?.parentElement?.closest<HTMLElement>("a, button") ?? null;
  // On closing with the keyboard, the focus goes back to the text (otherwise it would be lost when the element changes)
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (cursor === null && restoreFocus.current) {
      restoreFocus.current = false;
      (controlOf(view.current) ?? view.current)?.focus();
    }
  }, [cursor]);
  // It closes only once: Enter or Escape unmount the field, and the blur that comes afterwards does not count
  const open = useRef(false);
  const global = GLOBALS().has(docId) || undefined;
  const hidden = hiddenPart(docId, path) || undefined;
  // An empty text would have nowhere to click: a notice as wide as a word shows
  const empty = !String(bridge().value(docId, path) ?? "").trim();
  const Label = block ? "div" : "span";
  const errors = bridge()
    .errors(docId)
    .filter((e) => e.ruta === path)
    .map((e) => e.mensaje);
  const error = errors.length ? errors.join(" · ") : undefined;
  // A «38 / 70» counter while typing: it warns before the limit instead of cutting the text
  const [counter, setCounter] = useState<{
    n: number;
    max: number;
    top: number;
    left: number;
    /** Shared-info variables the text uses, with their value */
    variables: string;
  } | null>(null);
  const count = (el: HTMLElement) => {
    const max = bridge().limits(docId, path).maxLength;
    if (!max) return;
    const m = el.getBoundingClientRect();
    const values = bridge().variables();
    const variables = [...new Set(variablesIn(el.innerText))]
      .map((k) => (k in values ? `${k}: ${values[k]}` : `{${k}} no existe`))
      .join(" · ");
    setCounter({
      variables,
      // Like the schema: counted without the formatting marks
      n: plainText(el.innerText.replace(/\n+$/, "")).length,
      max,
      top: m.bottom + 6,
      left: m.left,
    });
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (cursor === null || !el) return;
    const value = String(bridge().value(docId, path) ?? "");
    open.current = true;
    el.textContent = value;
    el.focus();
    const node = el.firstChild ?? el;
    const r = document.createRange();
    r.setStart(node, Math.min(cursor, value.length));
    r.collapse(true);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(r);
    count(el);
    // Only on opening: while typing, the text belongs to the browser
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  /** Inside a <button> the field floats on top of the text, with its same typography. */
  const floatIfNeeded = (el: HTMLElement) => {
    if (!el.closest("button")) return;
    const m = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    setFloating({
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
    if (!editing) return;
    const proceed = () => {
      if (ref.current) count(ref.current);
      if (floatingRef.current && view.current) floatIfNeeded(view.current);
    };
    addEventListener("scroll", proceed, true);
    addEventListener("resize", proceed);
    return () => {
      removeEventListener("scroll", proceed, true);
      removeEventListener("resize", proceed);
    };
    // contar and flotarSiHaceFalta read refs: subscribing on opening is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    if (el.closest('[aria-hidden="true"]')) return setMode("oculto");
    const control = controlOf(el);
    if (!control) return setMode("propio");
    setMode("anidado");
    const openOnKey = (e: KeyboardEvent) => {
      if (e.target !== control) return;
      if (e.key !== "F2" && !(e.key === "Enter" && control.tagName === "A"))
        return;
      e.preventDefault();
      e.stopPropagation();
      floatIfNeeded(el);
      setCursor(String(bridge().value(docId, path) ?? "").length);
    };
    control.addEventListener("keydown", openOnKey);
    return () => control.removeEventListener("keydown", openOnKey);
  }, [editing, docId, path]);

  const close = (save: boolean) => {
    if (!open.current) return;
    open.current = false;
    const el = ref.current;
    if (save && el) {
      const value = el.innerText.replace(/\u00a0/g, " ").replace(/\n+$/, "");
      if (value !== bridge().value(docId, path))
        bridge().setValue(docId, path, value);
    }
    setCursor(null);
    setFloating(null);
    setCounter(null);
  };

  if (editing) {
    const field = (
      <Label
        key="editando"
        ref={ref as never}
        className={block ? "ed-text ed-block ed-editing" : "ed-text ed-editing"}
        data-global={global}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={block || undefined}
        spellCheck
        onBlur={() => close(true)}
        onInput={(e) => count(e.currentTarget)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            restoreFocus.current = true;
            close(false);
          } else if (e.key === "Enter" && !block && !e.shiftKey) {
            e.preventDefault();
            restoreFocus.current = true;
            close(true);
          }
        }}
        style={floating ?? undefined}
      />
    );
    const countBadge =
      counter &&
      createPortal(
        <span
          className="ed-counter"
          data-over={counter.n > counter.max || undefined}
          data-near={counter.n > counter.max * 0.9 || undefined}
          style={{ top: counter.top, left: counter.left }}
          aria-live="polite"
        >
          {counter.n} / {counter.max}
          {counter.variables && ` · ${counter.variables}`}
        </span>,
        document.body,
      );
    if (!floating)
      return (
        <>
          {field}
          {countBadge}
        </>
      );
    return (
      <>
        <Label
          key="vista"
          ref={view as never}
          className="ed-text ed-covered"
          aria-hidden
        >
          {children}
        </Label>
        {createPortal(field, document.body)}
        {countBadge}
      </>
    );
  }

  return (
    <Label
      key="vista"
      ref={view as never}
      tabIndex={mode === "propio" ? 0 : undefined}
      // A block with paragraphs may hold links: as a group (a button cannot contain controls)
      role={mode !== "propio" ? undefined : block ? "group" : "button"}
      aria-roledescription={mode === "propio" ? "texto editable" : undefined}
      aria-invalid={error ? true : undefined}
      onKeyDown={(e) => {
        // Enter, space or F2 open the text for typing, with the cursor at the end
        if (e.key !== "Enter" && e.key !== " " && e.key !== "F2") return;
        e.preventDefault();
        e.stopPropagation();
        floatIfNeeded(e.currentTarget);
        setCursor(String(bridge().value(docId, path) ?? "").length);
      }}
      className={block ? "ed-text ed-block" : "ed-text"}
      data-global={global}
      data-ed-hidden-part={hidden}
      data-ed-path={`${docId}|${path}`}
      data-error={error}
      title={
        error ??
        (mode === "anidado"
          ? "Clic para escribir (con el teclado: F2)"
          : "Clic para escribir")
      }
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const raw = String(bridge().value(docId, path) ?? "");
        const before = charactersBefore(e.currentTarget, e);
        floatIfNeeded(e.currentTarget);
        setCursor(before === null ? raw.length : rawPosition(raw, before));
      }}
    >
      {empty ? <span className="ed-empty">Escribe aquí</span> : children}
    </Label>
  );
}
