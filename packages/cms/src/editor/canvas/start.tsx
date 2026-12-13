/**
 * Canvas of the visual editor: the site's page, with its same components and styles, painted with
 * the panel's drafts. Links do not navigate: the page is chosen in the panel's bar.
 */
import { StrictMode, useContext, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  EditingContext,
  FrameContext,
  PromotionContext,
  type EditingHooks,
} from "../../site/context.ts";
import {
  configureEditor,
  type CanvasConfig,
  type EditorConfig,
} from "../config.ts";
import { isFrame } from "../documents.ts";
import type { Section as Seccion } from "../model.ts";
import { canvasConfig, setCanvasConfig } from "./canvas-config.ts";
import { PromotionPreview } from "./PromotionPreview.tsx";
import { SectionWrapper } from "./Wrapper.tsx";
import { CanvasContext, useCanvasState } from "./context.ts";
import { Gallery } from "./Gallery.tsx";
import { ItemControls } from "./Items.tsx";
import { WidgetControls } from "./Widgets.tsx";
import { Region } from "./Region.tsx";
import { EditableText } from "./Text.tsx";
import "./canvas.css";
import "../bridge.ts";

const edicion: EditingHooks = {
  Wrapper: ({ docId, section, index, children }) => (
    <SectionWrapper docId={docId} seccion={section as Seccion} indice={index}>
      {children}
    </SectionWrapper>
  ),
  Region: ({ docId, region, children }) => (
    <Region docId={docId} region={region}>
      {children}
    </Region>
  ),
  Empty: ({ docId }) => {
    const { Empty } = canvasConfig();
    const { abrirGaleria } = useContext(CanvasContext);
    return <Empty docId={docId} onAdd={() => abrirGaleria(docId, 0)} />;
  },
  Text: ({ docId, path, block, children }) => (
    <EditableText docId={docId} ruta={path} bloque={block}>
      {children}
    </EditableText>
  ),
};

const puente = window.parent.editor;

function Lienzo() {
  const {
    Routes: RutasSitio,
    Frame: PaginaMarco,
    Router: Pantalla,
  } = canvasConfig();
  const [ruta, setRuta] = useState(() => puente?.ruta() ?? "/");
  const estado = useCanvasState();
  const [, setRevision] = useState(0);
  useEffect(() => {
    if (!puente) return;
    const { pinDocuments: fijarDocumentos } = canvasConfig();
    let ultimoFoco = 0;
    const actualizar = () => {
      fijarDocumentos(puente.documentos());
      setRuta(puente.ruta());
      // To read the mode again (editing or read only) even if the route does not change
      setRevision((r) => r + 1);
      // Going to an error: after painting, scrolls to the field (or its section) and highlights it
      const foco = puente.foco();
      if (foco && foco.n !== ultimoFoco) {
        ultimoFoco = foco.n;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const seccion = /^secciones\.(\d+)/.exec(foco.ruta)?.[1];
            const el =
              document.querySelector(
                `[data-ed-ruta="${foco.docId}|${foco.ruta}"]`,
              ) ??
              document.querySelector(
                `[data-ed-seccion="${foco.docId}|${seccion}"]`,
              );
            el?.scrollIntoView({ block: "center" });
          }),
        );
      }
    };
    actualizar();
    return puente.suscribir(actualizar);
  }, []);
  if (!puente)
    return <p style={{ padding: 24 }}>Este lienzo se abre desde el panel.</p>;
  // An earlier version looks as on the site: no bars, no hidden sections and no editing
  const lectura = puente.soloLectura();
  // Avisos tab: the home page, not editable, with the popup being prepared
  const previa = puente.promocionPrevia();
  return (
    <CanvasContext.Provider value={estado.valor}>
      <EditingContext.Provider value={lectura ? null : edicion}>
        {/* The header, the footer and the floating button show or not depending on the panel's bar */}
        <FrameContext.Provider value={puente.marcoVisible()}>
          {/* The promotion popup does not show in the canvas (it shows in the Avisos tab) */}
          <PromotionContext.Provider value={false}>
            <Pantalla key={ruta} route={ruta}>
              {isFrame(ruta) ? <PaginaMarco route={ruta} /> : <RutasSitio />}
              {previa && <PromotionPreview previa={previa} />}
            </Pantalla>
          </PromotionContext.Provider>
        </FrameContext.Provider>
      </EditingContext.Provider>
      {!lectura && <ItemControls />}
      {!lectura && <WidgetControls />}
      {/* Announcements for screen readers (announce.ts) */}
      <div id="ed-anuncio" className="sr-only" aria-live="polite" />
      {estado.galeria && (
        <Gallery agregar={estado.agregar} cerrar={estado.cerrarGaleria} />
      )}
    </CanvasContext.Provider>
  );
}

/**
 * Starts the canvas (the site's lienzo.html): registers the configuration, listens to the keyboard and
 * the mouse and paints the page. `config` is the panel's same one; `canvas`, what the canvas takes from the site's code.
 */
export function startCanvas(config: EditorConfig, canvas: CanvasConfig) {
  configureEditor(config);
  setCanvasConfig(canvas);
  // Undo and redo also with the focus in the canvas (not while typing: there it undoes the text)
  document.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (
      !(e.metaKey || e.ctrlKey) ||
      t.isContentEditable ||
      /INPUT|TEXTAREA/.test(t.tagName)
    )
      return;
    const z = e.key.toLowerCase() === "z";
    if (z || e.key.toLowerCase() === "y") {
      e.preventDefault();
      if (z && !e.shiftKey) puente?.deshacer();
      else puente?.rehacer();
    }
  });

  /*
   * On phones and tablets, the settings are a sheet below the canvas: when it opens, the canvas shrinks.
   * The last thing touched (a text, a card) stays in view: if it ended up below the edge, it scrolls up.
   */
  let tocado: Element | null = null;
  document.addEventListener(
    "mousedown",
    (e) => {
      const t = e.target as Element;
      tocado = t.closest("[data-ed-ruta]") ?? t.closest("[data-ed-lista]") ?? t;
    },
    true,
  );
  addEventListener("resize", () => {
    const el =
      (document.activeElement?.closest("[data-ed-ruta]") as Element | null) ??
      (tocado?.isConnected ? tocado : null);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.bottom > innerHeight || r.top < 0)
      el.scrollIntoView({ block: "nearest" });
  });

  // In the editor, links and WhatsApp buttons do not leave the page
  document.addEventListener(
    "click",
    (e) => {
      if ((e.target as Element).closest("a")) e.preventDefault();
    },
    true,
  );

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Lienzo />
    </StrictMode>,
  );
}
