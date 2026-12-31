/**
 * The content panel. The bar reads in three groups: where I am (page and tab), how I see it (computer,
 * tablet or phone) and what I do (undo, unpublished changes and Publicar). Below, in Editar, the page
 * as it looks on the site (the canvas).
 */
import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Dialog,
  IconButton,
  Popover,
  Segment,
  SegmentedControl,
  Select,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tooltip,
} from "@majornutcracker/design-system-react";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBook,
  IconBraces,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDeviceTablet,
  IconExternalLink,
  IconLayoutNavbar,
  IconLogout,
} from "@tabler/icons-react";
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
import { BrandLogo, PanelTheme, PoweredBy } from "../PanelTheme.tsx";
import { chooseTheme, useThemeChoice, type ThemeChoice } from "../theme.ts";
import { PromotionPanel } from "./Promotion.tsx";
import { Canvas } from "./Canvas.tsx";
import { HistoryPanel } from "./History.tsx";
import { UnpublishedChanges, PublishDialog } from "./Publish.tsx";
import { Settings } from "./Settings.tsx";
import { SharedInfo } from "./SharedInfo.tsx";
import { Seo } from "./Seo.tsx";
import { WIDTH, type DeviceSize } from "./sizes.ts";

type TabId = "editar" | "seo" | "avisos" | "historial";

const SIZES = [
  { id: "desktop", name: "computadora", Icon: IconDeviceDesktop },
  { id: "tablet", name: "tablet", Icon: IconDeviceTablet },
  { id: "phone", name: "celular", Icon: IconDeviceMobile },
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

/** The bar's icon buttons: on a phone, a little smaller, so its second row fits from 320 px. */
const barIcon = "max-sm:size-9";

/** The content of a tab: a row (canvas and settings) or, on phones and tablets, a column. */
const tabPanel = "flex min-h-0 min-w-0 flex-1 max-lg:flex-col";

/** An option of the account menu: a whole row, with its icon. */
const accountOption =
  "flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-panel-sheet";

const THEMES: { value: ThemeChoice; name: string }[] = [
  { value: "claro", name: "Claro" },
  { value: "oscuro", name: "Oscuro" },
  { value: "sistema", name: "Sistema" },
];

/**
 * A circle with the initial: opens the account (which email signed in), the panel's theme, the Tutorial
 * (the guide, in another tab, to read it while editing) and «Salir» (ends the Cloudflare Access session).
 */
function Account({ email }: { email: string | null }) {
  const theme = useThemeChoice();
  if (!email) return null;
  return (
    <Popover
      label="Cuenta"
      align="end"
      width={288}
      trigger={
        <button
          type="button"
          aria-label={`Cuenta: ${email}`}
          className="block rounded-full"
        >
          <Avatar name={email} soft decorative />
        </button>
      }
    >
      {({ close }) => (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Avatar name={email} soft decorative />
            <span className="min-w-0">
              <span className="block text-xs text-panel-gray">
                Entraste como
              </span>
              <span className="block truncate font-medium" title={email}>
                {email}
              </span>
            </span>
          </div>
          <SegmentedControl
            label="Tema del panel"
            size="sm"
            block
            value={theme}
            onValueChange={(v) => chooseTheme(v as ThemeChoice)}
            className="border-t border-panel-line pt-3"
          >
            {THEMES.map(({ value, name }) => (
              <Segment key={value} value={value} label={name} />
            ))}
          </SegmentedControl>
          <ul className="-mx-3 -mb-1.5 border-t border-panel-line px-1.5 pt-1.5">
            {config().modules.tutorial && (
              <li>
                <a
                  href="/tutorial"
                  target="_blank"
                  rel="noopener"
                  onClick={close}
                  className={accountOption}
                >
                  <IconBook aria-hidden className="size-4 text-panel-gray" />
                  <span className="flex-1">Tutorial</span>
                  <IconExternalLink
                    aria-hidden
                    className="size-3.5 text-panel-gray"
                  />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              </li>
            )}
            <li>
              <a href="/cdn-cgi/access/logout" className={accountOption}>
                <IconLogout aria-hidden className="size-4 text-panel-gray" />
                Salir
              </a>
            </li>
          </ul>
          <div className="-mx-3 flex border-t border-panel-line px-3 pt-3 md:hidden">
            <PoweredBy />
          </div>
        </div>
      )}
    </Popover>
  );
}

export function App() {
  const e = useEditor();
  const [tab, setTab] = useState<TabId>("editar");
  const [size, setSize] = useState<DeviceSize>("desktop");
  const [email, setEmail] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<string[] | null>(null);
  const conflict = e.conflict;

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
    <Tooltip
      side="bottom"
      content={
        tab === "avisos"
          ? "En la vista previa de los avisos se ve la página completa"
          : inFrame
            ? "En esta página siempre se ven el encabezado y el pie"
            : e.frame
              ? "Ocultar el encabezado y el pie en las páginas"
              : "Mostrar el encabezado y el pie en las páginas"
      }
    >
      <IconButton
        className={barIcon}
        label="Mostrar el encabezado y el pie en las páginas"
        variant="secondary"
        pressed={fixedFrame || e.frame}
        disabled={fixedFrame}
        onClick={() => showFrame(!e.frame)}
      >
        <IconLayoutNavbar />
      </IconButton>
    </Tooltip>
  );

  return (
    <Tabs value={tab} onValueChange={(id) => setTab(id as TabId)}>
      <PanelTheme className="flex h-dvh flex-col">
        {/* On a computer, three zones (where I am, how I see it, what I do); on a phone, two rows */}
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-panel-line bg-panel-bg px-3 py-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
          {/* Where I am: the page and the tab */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <BrandLogo
              brand={config().brand}
              className="hidden sm:block lg:hidden xl:block"
            />
            <span
              aria-hidden
              className="hidden h-6 w-px bg-panel-line sm:block lg:hidden xl:block"
            />
            <Select
              variant="ghost"
              label="Página"
              hideLabel
              value={page.route}
              onChange={(ev) => selectRoute(ev.target.value)}
              className={cn(
                "max-w-40 max-sm:-ml-3 sm:max-w-56",
                (tab === "seo" || tab === "avisos") && "invisible",
              )}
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
            </Select>
            <TabList
              label="Secciones del panel"
              variant="bar"
              className="shrink-0 self-end"
            >
              {tabs().map(([id, name]) => (
                <Tab key={id} value={id}>
                  {name}
                </Tab>
              ))}
            </TabList>
          </div>

          {/* How I see it: the screen size of the canvas and whether the header and footer show */}
          <div
            className={cn(
              // On a phone the canvas is already phone-sized: there is no need to choose
              "hidden items-center gap-2 md:flex",
              tab === "seo" && "invisible",
            )}
          >
            <SegmentedControl
              label="Tamaño de pantalla"
              hideLabel
              value={size}
              onValueChange={(v) => setSize(v as DeviceSize)}
            >
              {SIZES.map(({ id, name, Icon }) => (
                <Segment
                  key={id}
                  value={id}
                  label={`Ver en ${name} (${WIDTH[id]} px)`}
                  hideLabel
                  icon={<Icon />}
                />
              ))}
            </SegmentedControl>
            {frameButton}
          </div>

          {/* What I do: shared info, undo, unpublished changes and Publicar */}
          <div className="flex w-full items-center justify-end gap-1 sm:gap-2 lg:w-auto">
            {tab !== "seo" && tab !== "avisos" && (
              <div className="md:hidden">{frameButton}</div>
            )}
            {config().sharedInfo.docId && (
              <Tooltip side="bottom" content="Información compartida">
                <IconButton
                  className={barIcon}
                  variant="secondary"
                  label="Información compartida: teléfono, correo, Facebook…"
                  onClick={() => showSharedInfo(true)}
                >
                  <IconBraces />
                </IconButton>
              </Tooltip>
            )}
            <div className="flex">
              <Tooltip side="bottom" content="Deshacer (⌘Z)">
                <IconButton
                  className={barIcon}
                  label="Deshacer"
                  disabled={!e.steps.back}
                  onClick={undo}
                >
                  <IconArrowBackUp />
                </IconButton>
              </Tooltip>
              <Tooltip side="bottom" content="Rehacer (⌘⇧Z)">
                <IconButton
                  className={barIcon}
                  label="Rehacer"
                  disabled={!e.steps.forward}
                  onClick={redo}
                >
                  <IconArrowForwardUp />
                </IconButton>
              </Tooltip>
            </div>
            {/* Fixed width: the status changing its text does not move the buttons on its left */}
            <div className="ml-auto flex w-12 min-w-6 justify-end lg:ml-0 xl:w-52">
              <UnpublishedChanges
                go={go}
                publishOnly={(id) => setPublishing([id])}
              />
            </div>
            {errors > 0 ? (
              // With errors nothing is published: the button goes to the first one
              <Button
                variant="danger"
                onClick={() => {
                  const id = goToError(toPublish);
                  if (id) go(id);
                }}
                // The promotion is published from its tab
                className={cn(
                  "w-32 min-w-0 shrink max-sm:px-3 sm:w-48",
                  tab === "avisos" && "invisible",
                )}
              >
                {errors === 1 ? "Corrige 1 campo" : `Corrige ${errors} campos`}
              </Button>
            ) : (
              <Button
                variant="accent"
                loading={e.publishing}
                disabled={!e.publishing && (!toPublish.length || !e.loaded)}
                onClick={() => setPublishing(toPublish)}
                title={label}
                // Fixed width: the page's name changes, the buttons do not move
                className={cn(
                  "w-32 min-w-0 shrink max-sm:px-3 sm:w-48",
                  tab === "avisos" && "invisible",
                )}
              >
                {e.publishing ? "Publicando…" : label}
              </Button>
            )}
            <Account email={email} />
          </div>
        </header>

        {e.notice && (
          <Alert variant="banner" onClose={dismissNotice}>
            {e.notice}
          </Alert>
        )}

        <SharedInfo />

        <PublishDialog
          open={publishing !== null}
          ids={publishing ?? []}
          close={() => setPublishing(null)}
        />

        {/* Not dismissible: what happens to the draft must be chosen */}
        <Dialog
          open={!!conflict}
          dismissible={false}
          bodyTone="primary"
          title={
            conflict &&
            `«${documentName(conflict.id)}» se publicó mientras la editabas`
          }
          actions={
            <>
              <Button variant="ghost" onClick={() => void takeNewerVersion()}>
                Cargar lo publicado
              </Button>
              <Button onClick={() => void keepMine()}>
                Seguir con mis cambios
              </Button>
            </>
          }
        >
          {conflict && (
            <div className="flex flex-col gap-2 text-sm">
              <p>
                {conflict.por === email || !conflict.por
                  ? "Se publicó desde otra sesión"
                  : `La publicó ${conflict.por}`}
                {conflict.en &&
                  ` (${new Date(conflict.en).toLocaleTimeString(
                    config().locale,
                    {
                      hour: "numeric",
                      minute: "2-digit",
                    },
                  )})`}
                . Tus cambios siguen guardados en este navegador.
              </p>
              <p className="text-panel-gray">
                Cargar lo publicado descarta tus cambios. Si sigues con los
                tuyos, al publicar reemplazan lo publicado.
              </p>
            </div>
          )}
        </Dialog>

        {/* On phones and tablets, in a column: the settings go below the canvas and push it up */}
        <main className="flex min-h-0 flex-1 max-lg:flex-col">
          {e.loadFailed && (
            <Alert tone="danger" className="m-6 flex-1 self-start">
              No se pudo cargar el contenido. Vuelve a entrar o inténtalo más
              tarde.
            </Alert>
          )}
          {!e.loaded && !e.loadFailed && (
            <div className="grid flex-1 place-items-center">
              <Spinner label="Cargando…" />
            </div>
          )}
          {e.loaded && (
            <>
              <TabPanel value="editar" flush className={tabPanel}>
                <div className="min-h-0 min-w-0 flex-1">
                  <Canvas size={size} />
                </div>
                <Settings />
              </TabPanel>
              <TabPanel value="historial" flush className={tabPanel}>
                <div className="h-full min-w-0 flex-1">
                  <HistoryPanel id={page.id} size={size} />
                </div>
              </TabPanel>
              <TabPanel value="avisos" flush className={tabPanel}>
                {/* The preview: the home page, as a visitor sees it, with the promotion on top */}
                <div className="min-h-0 min-w-0 flex-1">
                  <Canvas size={size} />
                </div>
                <PromotionPanel />
              </TabPanel>
              <TabPanel value="seo" flush className={tabPanel}>
                <div className="h-full min-w-0 flex-1">
                  <Seo />
                </div>
              </TabPanel>
            </>
          )}
        </main>

        {/* On a phone there is no room to spare: it goes in the account menu */}
        <footer className="hidden justify-end border-t border-panel-line bg-panel-bg px-3 py-1 md:flex">
          <PoweredBy />
        </footer>
      </PanelTheme>
    </Tabs>
  );
}
