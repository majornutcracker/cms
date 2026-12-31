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

type SectionType = string;

/**
 * The example section painted at 1040 px (still the computer view, with less margin than at 1280)
 * and scaled to fit whole in the thumbnail, centered
 * (it used to sit at the top, small and with a lot of white). inert: it is only to look at.
 */
const WIDTH = 1040;

/** If a thumbnail cannot be painted, it stays blank: the gallery keeps working. */
class Fallback extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

function Thumbnail({ type, variant }: { type: SectionType; variant?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const content = useRef<HTMLSpanElement>(null);
  const [setting, setSetting] = useState<CSSProperties>({ opacity: 0 });
  const example = window.parent.editor!.example;
  const { SectionPreview } = canvasConfig();
  useLayoutEffect(() => {
    const c = box.current;
    const s = content.current;
    if (!c || !s) return;
    const width = c.clientWidth;
    const height = c.clientHeight;
    const h = s.scrollHeight;
    const e = Math.min(width / WIDTH, height / h);
    setSetting({
      transform: `translate(${(width - WIDTH * e) / 2}px, ${(height - h * e) / 2}px) scale(${e})`,
    });
  }, []);
  return (
    <span ref={box} className="ed-thumbnail" aria-hidden inert>
      <span
        ref={content}
        className="ed-thumbnail-scale"
        style={{ width: WIDTH, ...setting }}
      >
        <Fallback>
          {/* The section painted by the site, with its own router */}
          <SectionPreview section={example(type, variant)} />
        </Fallback>
      </span>
    </span>
  );
}

export function Gallery({
  add,
  close,
}: {
  add: (type: SectionType, variant?: string) => void;
  close: () => void;
}) {
  useEffect(() => {
    // On closing, the focus goes back to the «Agregar sección» button that opened it
    const before = document.activeElement as HTMLElement | null;
    const f = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", f);
    // While open, the page behind does not move: neither with the wheel over the dark backdrop nor when
    // the gallery's list reaches its end (see also overscroll-behavior in canvas.css)
    const html = document.documentElement;
    html.classList.add("ed-no-scroll");
    return () => {
      removeEventListener("keydown", f);
      html.classList.remove("ed-no-scroll");
      if (before?.isConnected) before.focus();
    };
  }, [close]);
  // It is a piece of the panel, not of the page: it goes in the panel's theme
  const dark = window.parent.document.documentElement.dataset.theme === "dark";
  return (
    <div
      className="ed-gallery"
      data-ed-dark={dark || undefined}
      role="dialog"
      aria-modal
      aria-label="Agregar sección"
      onMouseDown={close}
    >
      <div className="ed-gallery-box" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ed-gallery-header">
          <h2>Agregar sección</h2>
          <button type="button" onClick={close}>
            Cerrar
          </button>
        </div>
        <div className="ed-gallery-groups">
          {CATALOG().map(({ group, entries }, g) => (
            <section key={group} aria-labelledby={`ed-group-${g}`}>
              <h3 id={`ed-group-${g}`}>{group}</h3>
              <ul>
                {entries.map((x, i) => (
                  <li key={`${x.type}:${x.variant ?? ""}`}>
                    <button
                      type="button"
                      autoFocus={g === 0 && i === 0}
                      onClick={() => add(x.type, x.variant)}
                    >
                      {/* inert: the thumbnail is only to look at; its buttons and links are not used */}
                      <Thumbnail type={x.type} variant={x.variant} />
                      <span className="ed-gallery-name">{x.name}</span>
                      <span className="ed-gallery-text">{x.description}</span>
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
