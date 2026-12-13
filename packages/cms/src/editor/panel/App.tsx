/**
 * The content panel. The bar reads in three groups: where I am (page and tab), how I see it (computer,
 * tablet or phone) and what I do (undo, unpublished changes and Publicar). Below, in Editar, the page
 * as it looks on the site (the canvas).
 */
import { useEffect, useId, useRef, useState } from "react";
import {
  BookOpen,
  Braces,
  ChevronDown,
  ExternalLink,
  LogOut,
  Monitor,
  PanelTop,
  Redo2,
  Smartphone,
  Tablet,
  Undo2,
} from "lucide-react";
import { api } from "../api.ts";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import {
  isGlobal,
  isFrame,
  FRAMES,
  documentName,
  PAGES,
  routeOf,
  SELECTABLE,
} from "../documents.ts";
import {
  load,
  dismissNotice,
  undo,
  selectRoute,
  showSharedInfo,
  goToError,
  showFrame,
  keepMine,
  redo,
  errorCount,
  useEditor,
  takeNewerVersion,
} from "../store.ts";
import { PromotionPanel } from "./Promotion.tsx";
import { Canvas } from "./Canvas.tsx";
import { HistoryPanel } from "./History.tsx";
import { UnpublishedChanges, PublishDialog } from "./Publish.tsx";
import { Settings } from "./Settings.tsx";
import { SharedInfo } from "./SharedInfo.tsx";
import { Seo } from "./Seo.tsx";
import { WIDTH, type DeviceSize } from "./sizes.ts";
import { Tip } from "./Tip.tsx";

type Pestana = "editar" | "seo" | "avisos" | "historial";

const TAMANOS = [
  { id: "computadora", nombre: "Computadora", Icono: Monitor },
  { id: "tablet", nombre: "Tablet", Icono: Tablet },
  { id: "celular", nombre: "Celular", Icono: Smartphone },
] as const;

const PESTANAS = [
  ["editar", "Editar"],
  ["seo", "SEO"],
  ["avisos", "Avisos"],
  ["historial", "Historial"],
] as const;

/** The site's tabs: SEO and Avisos, if it uses them. */
const pestanas = () => {
  const { seo, promotion } = config().modules;
  return PESTANAS.filter(
    ([id]) => (id !== "seo" || seo) && (id !== "avisos" || promotion),
  );
};

/** Icon button of the bar: 36 px high, with its name for screen readers. */
const icono =
  "grid size-9 place-items-center rounded-md text-panel-ink hover:bg-panel-sheet disabled:opacity-30 disabled:hover:bg-transparent";

/** An option of the account menu: a whole row, with its icon. */
const opcionCuenta =
  "flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-panel-sheet";

/**
 * A circle with the initial: opens the account (which email signed in), the Tutorial (the guide, in
 * another tab, to read it while editing) and «Salir» (ends the Cloudflare Access session).
 */
function Cuenta({ correo }: { correo: string | null }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!abierto) return;
    const fuera = (ev: PointerEvent) => {
      if (!caja.current?.contains(ev.target as Node)) setAbierto(false);
    };
    // Esc closes and gives the focus back to the circle
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      setAbierto(false);
      boton.current?.focus();
    };
    addEventListener("pointerdown", fuera);
    addEventListener("keydown", tecla);
    return () => {
      removeEventListener("pointerdown", fuera);
      removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  if (!correo) return null;
  return (
    <div
      ref={caja}
      className="relative"
      // Leaving the menu with Tab closes it
      onBlur={(ev) => {
        if (!caja.current?.contains(ev.relatedTarget as Node))
          setAbierto(false);
      }}
    >
      <button
        ref={boton}
        type="button"
        aria-label={`Cuenta: ${correo}`}
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto((a) => !a)}
        className={cn(
          "grid size-9 place-items-center rounded-full text-sm font-semibold uppercase",
          abierto
            ? "bg-panel-ink text-white"
            : "bg-panel-sheet hover:bg-panel-line",
        )}
      >
        {correo.charAt(0)}
      </button>
      {abierto && (
        <div
          id={id}
          className="absolute top-11 right-0 z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-panel-line bg-white text-sm shadow-[0_8px_24px_rgb(28_36_48/0.16)]"
        >
          <div className="flex items-center gap-3 border-b border-panel-line px-4 py-3">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-panel-ink text-sm font-semibold text-white uppercase"
            >
              {correo.charAt(0)}
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-panel-gray">
                Entraste como
              </span>
              <span className="block truncate font-medium" title={correo}>
                {correo}
              </span>
            </span>
          </div>
          <ul className="p-1.5">
            {config().modules.tutorial && (
              <li>
                <a
                  href="/tutorial"
                  target="_blank"
                  rel="noopener"
                  onClick={() => setAbierto(false)}
                  className={opcionCuenta}
                >
                  <BookOpen aria-hidden className="size-4 text-panel-gray" />
                  <span className="flex-1">Tutorial</span>
                  <ExternalLink
                    aria-hidden
                    className="size-3.5 text-panel-gray"
                  />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              </li>
            )}
            <li className="mt-1.5 border-t border-panel-line pt-1.5">
              <a href="/cdn-cgi/access/logout" className={opcionCuenta}>
                <LogOut aria-hidden className="size-4 text-panel-gray" />
                Salir
              </a>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

export function App() {
  const e = useEditor();
  const { Logo } = config().brand;
  const [pestana, setPestana] = useState<Pestana>("editar");
  const [tamano, setTamano] = useState<DeviceSize>("computadora");
  const [correo, setCorreo] = useState<string | null>(null);
  const [publicando, setPublicando] = useState<string[] | null>(null);
  const aviso = useRef<HTMLDialogElement>(null);
  const conflicto = e.conflicto;

  // The conflict notice is modal: what happens to the draft must be chosen
  useEffect(() => {
    const d = aviso.current;
    if (conflicto && !d?.open) d?.showModal();
    if (!conflicto && d?.open) d.close();
  }, [conflicto]);

  // ⌘Z / ⌘⇧Z (Ctrl on Windows) in the whole panel, except while typing in a field
  useEffect(() => {
    const teclas = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (!(ev.metaKey || ev.ctrlKey) || t.isContentEditable) return;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      const k = ev.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      ev.preventDefault();
      if (k === "z" && !ev.shiftKey) undo();
      else redo();
    };
    addEventListener("keydown", teclas);
    return () => removeEventListener("keydown", teclas);
  }, []);

  useEffect(() => {
    void load();
    api
      .yo()
      .then((y) => setCorreo(y.correo))
      .catch(() => {});
  }, []);

  // The chosen page: one of the site's or the header and footer of a brand
  const pagina =
    SELECTABLE().find((p) => p.ruta === e.ruta) ??
    SELECTABLE().find((p) => p.id === config().homeDocument)!;
  const enMarco = isFrame(pagina.ruta);
  // What the button publishes: the document on screen and the global ones with changes
  const seo = config().modules.seo?.docId;
  const actual = pestana === "seo" && seo ? seo : pagina.id;
  const globales = config()
    .documents.map((d) => d.id)
    .filter((id) => id !== actual && isGlobal(id) && e.pendientes.has(id));
  const aPublicar = [
    ...(e.pendientes.has(actual) ? [actual] : []),
    ...(pestana === "seo" ? [] : globales),
  ];
  const errores = errorCount(aPublicar);
  const etiqueta = e.pendientes.has(actual)
    ? `Publicar ${pestana === "seo" ? "SEO" : pagina.nombre}`
    : aPublicar.length
      ? "Publicar cambios"
      : `Publicar ${pestana === "seo" ? "SEO" : pagina.nombre}`;

  /**
   * Goes to a document: its page in Editar (the header and footer have their own), the SEO tab or, for
   * the shared info, its dialog.
   */
  const ir = (id: string) => {
    if (id === seo) return setPestana("seo");
    if (id === config().sharedInfo.docId) return showSharedInfo(true);
    const ruta = routeOf(id);
    if (ruta) selectRoute(ruta);
    setPestana("editar");
  };

  // Show the header and the footer on the pages. Only a view setting: on the site they are always there;
  // in «Encabezado y pie de página», they always show. On a computer it goes with the sizes; on a phone,
  // with the actions (otherwise it took a whole row of the bar)
  // In the promotion preview, the page shows complete, as on the site
  const marcoFijo = enMarco || pestana === "avisos";
  const botonMarco = (
    <Tip
      texto={
        pestana === "avisos"
          ? "En la vista previa de los avisos se ve la página completa"
          : enMarco
            ? "En esta página siempre se ven el encabezado y el pie"
            : e.marco
              ? "Ocultar el encabezado y el pie en las páginas"
              : "Mostrar el encabezado y el pie en las páginas"
      }
    >
      <button
        type="button"
        aria-label="Mostrar el encabezado y el pie en las páginas"
        aria-pressed={marcoFijo || e.marco}
        disabled={marcoFijo}
        onClick={() => showFrame(!e.marco)}
        className={cn(
          "grid h-9 w-10 place-items-center rounded-sm border border-panel-line disabled:opacity-40",
          e.marco || marcoFijo
            ? "bg-panel-ink text-white"
            : "text-panel-gray hover:bg-panel-sheet hover:text-panel-ink",
        )}
      >
        <PanelTop aria-hidden className="size-4" />
      </button>
    </Tip>
  );

  return (
    <div className="panel flex h-dvh flex-col font-panel text-panel-ink">
      {/* On a computer, three zones (where I am, how I see it, what I do); on a phone, two rows */}
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-panel-line bg-white px-3 py-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
        {/* Where I am: the page and the tab */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Logo className="hidden h-7 shrink-0 sm:block lg:hidden xl:block" />
          <span
            aria-hidden
            className="hidden h-6 w-px bg-panel-line sm:block lg:hidden xl:block"
          />
          <label
            className={cn(
              "relative flex min-w-0 items-center",
              (pestana === "seo" || pestana === "avisos") && "invisible",
            )}
          >
            <span className="sr-only">Página</span>
            <select
              value={pagina.ruta}
              onChange={(ev) => selectRoute(ev.target.value)}
              className="own-select h-9 min-w-0 max-w-40 appearance-none sm:max-w-56 truncate rounded-md bg-transparent py-1 pr-8 pl-2 text-base font-semibold hover:bg-panel-sheet"
            >
              <optgroup label="En todas las páginas">
                {FRAMES().map((p) => (
                  <option key={p.id} value={p.ruta}>
                    {e.pendientes.has(p.id) ? `● ${p.nombre}` : p.nombre}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Páginas">
                {PAGES().map((p) => (
                  <option key={p.id} value={p.ruta}>
                    {e.pendientes.has(p.id) ? `● ${p.nombre}` : p.nombre}
                  </option>
                ))}
              </optgroup>
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute right-2 size-4"
            />
          </label>
          <nav
            aria-label="Secciones del panel"
            className="flex shrink-0 rounded-sm bg-panel-sheet p-0.5"
          >
            {pestanas().map(([id, nombre]) => (
              <button
                key={id}
                type="button"
                aria-current={pestana === id ? "page" : undefined}
                onClick={() => setPestana(id)}
                className={cn(
                  "h-8 rounded-[6px] px-2 text-sm sm:px-3",
                  pestana === id
                    ? "bg-white font-semibold shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                    : "text-panel-gray hover:text-panel-ink",
                )}
              >
                {nombre}
              </button>
            ))}
          </nav>
        </div>

        {/* How I see it: the screen size of the canvas and whether the header and footer show */}
        <div
          className={cn(
            // On a phone the canvas is already phone-sized: there is no need to choose
            "hidden items-center gap-2 md:flex",
            pestana === "seo" && "invisible",
          )}
        >
          <div
            role="group"
            aria-label="Tamaño de pantalla"
            className="flex rounded-sm bg-panel-sheet p-0.5"
          >
            {TAMANOS.map(({ id, nombre, Icono }) => (
              <Tip
                key={id}
                texto={`Ver en ${nombre.toLowerCase()} (${WIDTH[id]} px)`}
              >
                <button
                  type="button"
                  aria-label={nombre}
                  aria-pressed={tamano === id}
                  onClick={() => setTamano(id)}
                  className={cn(
                    "grid h-8 w-10 place-items-center rounded-[6px]",
                    tamano === id
                      ? "bg-white shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                      : "text-panel-gray hover:text-panel-ink",
                  )}
                >
                  <Icono aria-hidden className="size-4" />
                </button>
              </Tip>
            ))}
          </div>
          {botonMarco}
        </div>

        {/* What I do: shared info, undo, unpublished changes and Publicar */}
        <div className="flex w-full items-center justify-end gap-2 lg:w-auto">
          {pestana !== "seo" && pestana !== "avisos" && (
            <div className="md:hidden">{botonMarco}</div>
          )}
          <Tip texto="Información compartida">
            <button
              type="button"
              aria-label="Información compartida: teléfono, correo, Facebook…"
              onClick={() => showSharedInfo(true)}
              className={cn(icono, "rounded-sm border border-panel-line")}
            >
              <Braces className="size-4" aria-hidden />
            </button>
          </Tip>
          <div className="flex rounded-sm border border-panel-line">
            <Tip texto="Deshacer (⌘Z)">
              <button
                type="button"
                aria-label="Deshacer"
                disabled={!e.pasos.atras}
                onClick={undo}
                className={icono}
              >
                <Undo2 className="size-4" aria-hidden />
              </button>
            </Tip>
            <Tip texto="Rehacer (⌘⇧Z)">
              <button
                type="button"
                aria-label="Rehacer"
                disabled={!e.pasos.adelante}
                onClick={redo}
                className={icono}
              >
                <Redo2 className="size-4" aria-hidden />
              </button>
            </Tip>
          </div>
          {/* Fixed width: the status changing its text does not move the buttons on its left */}
          <div className="ml-auto flex w-12 justify-end lg:ml-0 xl:w-52">
            <UnpublishedChanges
              ir={ir}
              publicarSolo={(id) => setPublicando([id])}
            />
          </div>
          {errores > 0 ? (
            // With errors nothing is published: the button goes to the first one
            <button
              type="button"
              onClick={() => {
                const id = goToError(aPublicar);
                if (id) ir(id);
              }}
              className={cn(
                "h-9 w-32 truncate rounded-sm bg-panel-error px-3 text-sm font-medium text-white sm:w-48",
                // The promotion is published from its tab
                pestana === "avisos" && "invisible",
              )}
            >
              {errores === 1 ? "Corrige 1 campo" : `Corrige ${errores} campos`}
            </button>
          ) : (
            <button
              type="button"
              disabled={!aPublicar.length || e.publicando || !e.cargado}
              onClick={() => setPublicando(aPublicar)}
              title={etiqueta}
              // Fixed width: the page's name changes, the buttons do not move
              className={cn(
                "h-9 w-32 truncate rounded-sm bg-panel-ink px-3 text-sm font-medium text-white disabled:opacity-40 sm:w-48",
                pestana === "avisos" && "invisible",
              )}
            >
              {e.publicando ? "Publicando…" : etiqueta}
            </button>
          )}
          <Cuenta correo={correo} />
        </div>
      </header>

      {e.aviso && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 border-b border-panel-line bg-panel-highlight/40 px-4 py-2 text-sm"
        >
          <span>{e.aviso}</span>
          <button type="button" onClick={dismissNotice} className="underline">
            Cerrar
          </button>
        </div>
      )}

      <SharedInfo />

      <PublishDialog
        abierto={publicando !== null}
        ids={publicando ?? []}
        cerrar={() => setPublicando(null)}
      />

      <dialog
        ref={aviso}
        aria-labelledby="conflicto-titulo"
        // Escape does not close it: a choice must be made
        onCancel={(ev) => ev.preventDefault()}
        className="m-auto w-[min(30rem,calc(100%-2rem))] rounded-lg bg-white p-6 text-panel-ink backdrop:bg-panel-ink/40"
      >
        {conflicto && (
          <>
            <h2 id="conflicto-titulo" className="text-lg font-semibold">
              «{documentName(conflicto.id)}» se publicó mientras la editabas
            </h2>
            <p className="mt-2 text-sm">
              {conflicto.por === correo || !conflicto.por
                ? "Se publicó desde otra sesión"
                : `La publicó ${conflicto.por}`}
              {conflicto.en &&
                ` (${new Date(conflicto.en).toLocaleTimeString(
                  config().locale,
                  {
                    hour: "numeric",
                    minute: "2-digit",
                  },
                )})`}
              . Tus cambios siguen guardados en este navegador.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void takeNewerVersion()}
                className="h-9 rounded-md px-4 text-sm hover:bg-panel-sheet"
              >
                Cargar lo publicado
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void keepMine()}
                className="h-9 rounded-md bg-panel-ink px-4 text-sm font-medium text-white"
              >
                Seguir con mis cambios
              </button>
            </div>
            <p className="mt-3 text-xs text-panel-gray">
              Cargar lo publicado descarta tus cambios. Si sigues con los tuyos,
              al publicar reemplazan lo publicado.
            </p>
          </>
        )}
      </dialog>

      {/* On phones and tablets, in a column: the settings go below the canvas and push it up */}
      <main className="flex min-h-0 flex-1 max-lg:flex-col">
        {e.falloCarga && (
          <p className="p-6 text-panel-error">
            No se pudo cargar el contenido. Vuelve a entrar o inténtalo más
            tarde.
          </p>
        )}
        {!e.cargado && !e.falloCarga && (
          <p className="p-6 text-panel-gray">Cargando…</p>
        )}
        {e.cargado && pestana === "editar" && (
          <>
            <div className="min-h-0 min-w-0 flex-1">
              <Canvas tamano={tamano} />
            </div>
            <Settings />
          </>
        )}
        {e.cargado && pestana === "historial" && (
          <div className="h-full min-w-0 flex-1">
            <HistoryPanel id={pagina.id} tamano={tamano} />
          </div>
        )}
        {e.cargado && pestana === "avisos" && (
          <>
            {/* The preview: the home page, as a visitor sees it, with the promotion on top */}
            <div className="min-h-0 min-w-0 flex-1">
              <Canvas tamano={tamano} />
            </div>
            <PromotionPanel />
          </>
        )}
        {e.cargado && pestana === "seo" && (
          <div className="h-full min-w-0 flex-1">
            <Seo />
          </div>
        )}
      </main>
    </div>
  );
}
