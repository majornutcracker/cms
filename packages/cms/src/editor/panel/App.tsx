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

type Tab = "editar" | "seo" | "avisos" | "historial";

const SIZES = [
  { id: "desktop", name: "Computadora", Icon: Monitor },
  { id: "tablet", name: "Tablet", Icon: Tablet },
  { id: "phone", name: "Celular", Icon: Smartphone },
] as const;

const TABS = [
  ["editar", "Editar"],
  ["seo", "SEO"],
  ["avisos", "Avisos"],
  ["historial", "Historial"],
] as const;

/** The site's tabs: SEO and Avisos, if it uses them. */
const tabs = () => {
  const { seo, promotion } = config().modules;
  return TABS.filter(
    ([id]) => (id !== "seo" || seo) && (id !== "avisos" || promotion),
  );
};

/** Icon button of the bar: 36 px high, with its name for screen readers. */
const icon =
  "grid size-9 place-items-center rounded-md text-panel-ink hover:bg-panel-sheet disabled:opacity-30 disabled:hover:bg-transparent";

/** An option of the account menu: a whole row, with its icon. */
const accountOption =
  "flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-panel-sheet";

/**
 * A circle with the initial: opens the account (which email signed in), the Tutorial (the guide, in
 * another tab, to read it while editing) and «Salir» (ends the Cloudflare Access session).
 */
function Account({ email }: { email: string | null }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    };
    // Esc closes and gives the focus back to the circle
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    addEventListener("pointerdown", outside);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("keydown", key);
    };
  }, [open]);
  if (!email) return null;
  return (
    <div
      ref={box}
      className="relative"
      // Leaving the menu with Tab closes it
      onBlur={(ev) => {
        if (!box.current?.contains(ev.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={`Cuenta: ${email}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((a) => !a)}
        className={cn(
          "grid size-9 place-items-center rounded-full text-sm font-semibold uppercase",
          open
            ? "bg-panel-ink text-white"
            : "bg-panel-sheet hover:bg-panel-line",
        )}
      >
        {email.charAt(0)}
      </button>
      {open && (
        <div
          id={id}
          className="absolute top-11 right-0 z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-panel-line bg-white text-sm shadow-[0_8px_24px_rgb(28_36_48/0.16)]"
        >
          <div className="flex items-center gap-3 border-b border-panel-line px-4 py-3">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-panel-ink text-sm font-semibold text-white uppercase"
            >
              {email.charAt(0)}
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-panel-gray">
                Entraste como
              </span>
              <span className="block truncate font-medium" title={email}>
                {email}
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
                  onClick={() => setOpen(false)}
                  className={accountOption}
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
              <a href="/cdn-cgi/access/logout" className={accountOption}>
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
  const [tab, setTab] = useState<Tab>("editar");
  const [size, setSize] = useState<DeviceSize>("desktop");
  const [email, setEmail] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<string[] | null>(null);
  const notice = useRef<HTMLDialogElement>(null);
  const conflict = e.conflict;

  // The conflict notice is modal: what happens to the draft must be chosen
  useEffect(() => {
    const d = notice.current;
    if (conflict && !d?.open) d?.showModal();
    if (!conflict && d?.open) d.close();
  }, [conflict]);

  // ⌘Z / ⌘⇧Z (Ctrl on Windows) in the whole panel, except while typing in a field
  useEffect(() => {
    const keys = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (!(ev.metaKey || ev.ctrlKey) || t.isContentEditable) return;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      const k = ev.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      ev.preventDefault();
      if (k === "z" && !ev.shiftKey) undo();
      else redo();
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, []);

  useEffect(() => {
    void load();
    api
      .me()
      .then((y) => setEmail(y.correo))
      .catch(() => {});
  }, []);

  // The chosen page: one of the site's or the header and footer of a brand
  const page =
    SELECTABLE().find((p) => p.route === e.route) ??
    SELECTABLE().find((p) => p.id === config().homeDocument)!;
  const inFrame = isFrame(page.route);
  // What the button publishes: the document on screen and the global ones with changes
  const seo = config().modules.seo?.docId;
  const current = tab === "seo" && seo ? seo : page.id;
  const globals = config()
    .documents.map((d) => d.id)
    .filter((id) => id !== current && isGlobal(id) && e.pending.has(id));
  const toPublish = [
    ...(e.pending.has(current) ? [current] : []),
    ...(tab === "seo" ? [] : globals),
  ];
  const errors = errorCount(toPublish);
  const label = e.pending.has(current)
    ? `Publicar ${tab === "seo" ? "SEO" : page.name}`
    : toPublish.length
      ? "Publicar cambios"
      : `Publicar ${tab === "seo" ? "SEO" : page.name}`;

  /**
   * Goes to a document: its page in Editar (the header and footer have their own), the SEO tab or, for
   * the shared info, its dialog.
   */
  const go = (id: string) => {
    if (id === seo) return setTab("seo");
    if (id === config().sharedInfo.docId) return showSharedInfo(true);
    const route = routeOf(id);
    if (route) selectRoute(route);
    setTab("editar");
  };

  // Show the header and the footer on the pages. Only a view setting: on the site they are always there;
  // in «Encabezado y pie de página», they always show. On a computer it goes with the sizes; on a phone,
  // with the actions (otherwise it took a whole row of the bar)
  // In the promotion preview, the page shows complete, as on the site
  const fixedFrame = inFrame || tab === "avisos";
  const frameButton = (
    <Tip
      text={
        tab === "avisos"
          ? "En la vista previa de los avisos se ve la página completa"
          : inFrame
            ? "En esta página siempre se ven el encabezado y el pie"
            : e.frame
              ? "Ocultar el encabezado y el pie en las páginas"
              : "Mostrar el encabezado y el pie en las páginas"
      }
    >
      <button
        type="button"
        aria-label="Mostrar el encabezado y el pie en las páginas"
        aria-pressed={fixedFrame || e.frame}
        disabled={fixedFrame}
        onClick={() => showFrame(!e.frame)}
        className={cn(
          "grid h-9 w-10 place-items-center rounded-sm border border-panel-line disabled:opacity-40",
          e.frame || fixedFrame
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
          <Logo className="hidden h-7 w-auto shrink-0 sm:block lg:hidden xl:block" />
          <span
            aria-hidden
            className="hidden h-6 w-px bg-panel-line sm:block lg:hidden xl:block"
          />
          <label
            className={cn(
              "relative flex min-w-0 items-center",
              (tab === "seo" || tab === "avisos") && "invisible",
            )}
          >
            <span className="sr-only">Página</span>
            <select
              value={page.route}
              onChange={(ev) => selectRoute(ev.target.value)}
              className="own-select h-9 min-w-0 max-w-40 appearance-none sm:max-w-56 truncate rounded-md bg-transparent py-1 pr-8 pl-2 text-base font-semibold hover:bg-panel-sheet"
            >
              <optgroup label="En todas las páginas">
                {FRAMES().map((p) => (
                  <option key={p.id} value={p.route}>
                    {e.pending.has(p.id) ? `● ${p.name}` : p.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Páginas">
                {PAGES().map((p) => (
                  <option key={p.id} value={p.route}>
                    {e.pending.has(p.id) ? `● ${p.name}` : p.name}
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
            {tabs().map(([id, name]) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
                className={cn(
                  "h-8 rounded-[6px] px-2 text-sm sm:px-3",
                  tab === id
                    ? "bg-white font-semibold shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                    : "text-panel-gray hover:text-panel-ink",
                )}
              >
                {name}
              </button>
            ))}
          </nav>
        </div>

        {/* How I see it: the screen size of the canvas and whether the header and footer show */}
        <div
          className={cn(
            // On a phone the canvas is already phone-sized: there is no need to choose
            "hidden items-center gap-2 md:flex",
            tab === "seo" && "invisible",
          )}
        >
          <div
            role="group"
            aria-label="Tamaño de pantalla"
            className="flex rounded-sm bg-panel-sheet p-0.5"
          >
            {SIZES.map(({ id, name, Icon }) => (
              <Tip
                key={id}
                text={`Ver en ${name.toLowerCase()} (${WIDTH[id]} px)`}
              >
                <button
                  type="button"
                  aria-label={name}
                  aria-pressed={size === id}
                  onClick={() => setSize(id)}
                  className={cn(
                    "grid h-8 w-10 place-items-center rounded-[6px]",
                    size === id
                      ? "bg-white shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                      : "text-panel-gray hover:text-panel-ink",
                  )}
                >
                  <Icon aria-hidden className="size-4" />
                </button>
              </Tip>
            ))}
          </div>
          {frameButton}
        </div>

        {/* What I do: shared info, undo, unpublished changes and Publicar */}
        <div className="flex w-full items-center justify-end gap-2 lg:w-auto">
          {tab !== "seo" && tab !== "avisos" && (
            <div className="md:hidden">{frameButton}</div>
          )}
          {config().sharedInfo.docId && (
            <Tip text="Información compartida">
              <button
                type="button"
                aria-label="Información compartida: teléfono, correo, Facebook…"
                onClick={() => showSharedInfo(true)}
                className={cn(icon, "rounded-sm border border-panel-line")}
              >
                <Braces className="size-4" aria-hidden />
              </button>
            </Tip>
          )}
          <div className="flex rounded-sm border border-panel-line">
            <Tip text="Deshacer (⌘Z)">
              <button
                type="button"
                aria-label="Deshacer"
                disabled={!e.steps.back}
                onClick={undo}
                className={icon}
              >
                <Undo2 className="size-4" aria-hidden />
              </button>
            </Tip>
            <Tip text="Rehacer (⌘⇧Z)">
              <button
                type="button"
                aria-label="Rehacer"
                disabled={!e.steps.forward}
                onClick={redo}
                className={icon}
              >
                <Redo2 className="size-4" aria-hidden />
              </button>
            </Tip>
          </div>
          {/* Fixed width: the status changing its text does not move the buttons on its left */}
          <div className="ml-auto flex w-12 justify-end lg:ml-0 xl:w-52">
            <UnpublishedChanges
              go={go}
              publishOnly={(id) => setPublishing([id])}
            />
          </div>
          {errors > 0 ? (
            // With errors nothing is published: the button goes to the first one
            <button
              type="button"
              onClick={() => {
                const id = goToError(toPublish);
                if (id) go(id);
              }}
              className={cn(
                "h-9 w-32 truncate rounded-sm bg-panel-error px-3 text-sm font-medium text-white sm:w-48",
                // The promotion is published from its tab
                tab === "avisos" && "invisible",
              )}
            >
              {errors === 1 ? "Corrige 1 campo" : `Corrige ${errors} campos`}
            </button>
          ) : (
            <button
              type="button"
              disabled={!toPublish.length || e.publishing || !e.loaded}
              onClick={() => setPublishing(toPublish)}
              title={label}
              // Fixed width: the page's name changes, the buttons do not move
              className={cn(
                "h-9 w-32 truncate rounded-sm bg-panel-ink px-3 text-sm font-medium text-white disabled:opacity-40 sm:w-48",
                tab === "avisos" && "invisible",
              )}
            >
              {e.publishing ? "Publicando…" : label}
            </button>
          )}
          <Account email={email} />
        </div>
      </header>

      {e.notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 border-b border-panel-line bg-panel-highlight/40 px-4 py-2 text-sm"
        >
          <span>{e.notice}</span>
          <button type="button" onClick={dismissNotice} className="underline">
            Cerrar
          </button>
        </div>
      )}

      <SharedInfo />

      <PublishDialog
        open={publishing !== null}
        ids={publishing ?? []}
        close={() => setPublishing(null)}
      />

      <dialog
        ref={notice}
        aria-labelledby="conflicto-titulo"
        // Escape does not close it: a choice must be made
        onCancel={(ev) => ev.preventDefault()}
        className="m-auto w-[min(30rem,calc(100%-2rem))] rounded-lg bg-white p-6 text-panel-ink backdrop:bg-panel-ink/40"
      >
        {conflict && (
          <>
            <h2 id="conflicto-titulo" className="text-lg font-semibold">
              «{documentName(conflict.id)}» se publicó mientras la editabas
            </h2>
            <p className="mt-2 text-sm">
              {conflict.por === email || !conflict.por
                ? "Se publicó desde otra sesión"
                : `La publicó ${conflict.por}`}
              {conflict.en &&
                ` (${new Date(conflict.en).toLocaleTimeString(config().locale, {
                  hour: "numeric",
                  minute: "2-digit",
                })})`}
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
        {e.loadFailed && (
          <p className="p-6 text-panel-error">
            No se pudo cargar el contenido. Vuelve a entrar o inténtalo más
            tarde.
          </p>
        )}
        {!e.loaded && !e.loadFailed && (
          <p className="p-6 text-panel-gray">Cargando…</p>
        )}
        {e.loaded && tab === "editar" && (
          <>
            <div className="min-h-0 min-w-0 flex-1">
              <Canvas size={size} />
            </div>
            <Settings />
          </>
        )}
        {e.loaded && tab === "historial" && (
          <div className="h-full min-w-0 flex-1">
            <HistoryPanel id={page.id} size={size} />
          </div>
        )}
        {e.loaded && tab === "avisos" && (
          <>
            {/* The preview: the home page, as a visitor sees it, with the promotion on top */}
            <div className="min-h-0 min-w-0 flex-1">
              <Canvas size={size} />
            </div>
            <PromotionPanel />
          </>
        )}
        {e.loaded && tab === "seo" && (
          <div className="h-full min-w-0 flex-1">
            <Seo />
          </div>
        )}
      </main>
    </div>
  );
}
