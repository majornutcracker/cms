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
import type { Section } from "../model.ts";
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

const editingHooks: EditingHooks = {
  Wrapper: ({ docId, section, index, children }) => (
    <SectionWrapper docId={docId} section={section as Section} index={index}>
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
    const { openGallery } = useContext(CanvasContext);
    return <Empty docId={docId} onAdd={() => openGallery(docId, 0)} />;
  },
  Text: ({ docId, path, block, children }) => (
    <EditableText docId={docId} path={path} block={block}>
      {children}
    </EditableText>
  ),
};

const bridge = window.parent.editor;

function Canvas() {
  const {
    Routes: SiteRoutes,
    Frame: FramePage,
    Router: Screen,
  } = canvasConfig();
  const [route, setPath] = useState(() => bridge?.route() ?? "/");
  const state = useCanvasState();
  const [, setRevision] = useState(0);
  useEffect(() => {
    if (!bridge) return;
    const { pinDocuments } = canvasConfig();
    let lastFocus = 0;
    const update = () => {
      pinDocuments(bridge.documents());
      setPath(bridge.route());
      // To read the mode again (editing or read only) even if the route does not change
      setRevision((r) => r + 1);
      // Going to an error: after painting, scrolls to the field (or its section) and highlights it
      const focus = bridge.focus();
      if (focus && focus.n !== lastFocus) {
        lastFocus = focus.n;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const section = /^secciones\.(\d+)/.exec(focus.path)?.[1];
            const el =
              document.querySelector(
                `[data-ed-path="${focus.docId}|${focus.path}"]`,
              ) ??
              document.querySelector(
                `[data-ed-section="${focus.docId}|${section}"]`,
              );
            el?.scrollIntoView({ block: "center" });
          }),
        );
      }
    };
    update();
    return bridge.subscribe(update);
  }, []);
  if (!bridge)
    return <p style={{ padding: 24 }}>Este lienzo se abre desde el panel.</p>;
  // An earlier version looks as on the site: no bars, no hidden sections and no editing
  const reading = bridge.readOnly();
  // Avisos tab: the home page, not editable, with the popup being prepared
  const preview = bridge.promotionPreview();
  return (
    <CanvasContext.Provider value={state.value}>
      <EditingContext.Provider value={reading ? null : editingHooks}>
        {/* The header, the footer and the floating button show or not depending on the panel's bar */}
        <FrameContext.Provider value={bridge.frameVisible()}>
          {/* The promotion popup does not show in the canvas (it shows in the Avisos tab) */}
          <PromotionContext.Provider value={false}>
            <Screen key={route} route={route}>
              {FramePage && isFrame(route) ? (
                <FramePage route={route} />
              ) : (
                <SiteRoutes />
              )}
              {preview && <PromotionPreview preview={preview} />}
            </Screen>
          </PromotionContext.Provider>
        </FrameContext.Provider>
      </EditingContext.Provider>
      {!reading && <ItemControls />}
      {!reading && <WidgetControls />}
      {/* Announcements for screen readers (announce.ts) */}
      <div id="ed-announcer" className="sr-only" aria-live="polite" />
      {state.gallery && <Gallery add={state.add} close={state.closeGallery} />}
    </CanvasContext.Provider>
  );
}

/**
 * Starts the canvas (the site's lienzo.html): registers the configuration, listens to the keyboard and
 * the mouse and paints the page. `config` is the panel's same one; `canvas`, what the canvas takes from the site's code.
 */
export function startCanvas(config: EditorConfig, canvas: CanvasConfig) {
  // What one configuration turns on, the other must be able to paint
  if (config.frames?.length && !canvas.Frame)
    throw new Error("startCanvas: `frames` needs the canvas's `Frame`");
  if (config.modules?.promotion && !canvas.PromotionDialog)
    throw new Error(
      "startCanvas: the promotion module needs `PromotionDialog`",
    );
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
      if (z && !e.shiftKey) bridge?.undo();
      else bridge?.redo();
    }
  });

  /*
   * On phones and tablets, the settings are a sheet below the canvas: when it opens, the canvas shrinks.
   * The last thing touched (a text, a card) stays in view: if it ended up below the edge, it scrolls up.
   */
  let touched: Element | null = null;
  document.addEventListener(
    "mousedown",
    (e) => {
      const t = e.target as Element;
      touched = t.closest("[data-ed-path]") ?? t.closest("[data-ed-list]") ?? t;
    },
    true,
  );
  addEventListener("resize", () => {
    const el =
      (document.activeElement?.closest("[data-ed-path]") as Element | null) ??
      (touched?.isConnected ? touched : null);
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
      <Canvas />
    </StrictMode>,
  );
}
