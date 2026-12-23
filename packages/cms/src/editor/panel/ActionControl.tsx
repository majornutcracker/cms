/**
 * «Qué hace» of a button (the `destino` schema). At the top, a sentence with what it will do («Lleva a
 * Conócenos › Valores»). Below, the actions that button accepts as visible options and, depending on
 * the chosen one, where to: the pages, the sections (on two lines: title and type), the link's address
 * or the WhatsApp message with its text. Only existing pages are offered: the panel does not create pages.
 */
import { useId, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ChevronsUpDown,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
} from "lucide-react";
import { CUSTOM_MESSAGE } from "../../schema/custom-message.ts";
import { config } from "../config.ts";
import type { Page } from "../model.ts";
import { cn } from "../cn.ts";
import {
  asLink,
  CONTACTS,
  DESTINATIONS,
  domainOf,
  MESSAGE_NAMES,
  normalizeUrl,
  actionProblem,
  actionSummary,
  sectionsOf,
  actionKind,
  type ActionKind,
} from "../actions.ts";
import { useEditor } from "../store.ts";
import { CustomMessage } from "./CustomMessage.tsx";

const OPTIONS: Record<
  ActionKind | "desplegable",
  { name: string; help: string; Icon: typeof FileText }
> = {
  pagina: {
    name: "Ir a una página",
    help: "Una página del sitio y, si quieres, una de sus secciones",
    Icon: FileText,
  },
  seccion: {
    name: "Bajar a una sección",
    help: "Se queda en esta página y baja hasta ella",
    Icon: ArrowDownToLine,
  },
  externo: {
    name: "Abrir un enlace externo",
    help: "Otra web, en otra pestaña",
    Icon: ExternalLink,
  },
  whatsapp: {
    name: "Abrir WhatsApp",
    help: "Con uno de los mensajes de la información general",
    Icon: MessageCircle,
  },
  contacto: {
    name: "Correo o Facebook",
    help: "Los de la información compartida",
    Icon: Mail,
  },
  desplegable: {
    name: "Desplegable",
    help: "Abre una lista de hasta 4 opciones",
    Icon: ChevronsUpDown,
  },
};

const row =
  "flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-panel-sheet has-[:checked]:bg-panel-highlight/40";
const entry =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";

/** The usual one of the options, or the first the site has. */
const usual = (keys: readonly string[], wanted: string) =>
  keys.includes(wanted) ? wanted : (keys[0] ?? wanted);
const firstContact = () => usual(Object.keys(CONTACTS()), "contacto:correo");
const firstMessage = () => usual(config().whatsappMessages.keys, "general");

/** List of radio options in rows (pages, sections, messages). */
function Rows({
  label,
  children,
  tall,
}: {
  label: string;
  children: ReactNode;
  tall?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="mb-1 text-xs font-medium text-panel-gray">{label}</p>
      <div
        className={cn(
          "flex flex-col rounded-md border border-panel-line p-1",
          tall && "max-h-60 overflow-y-auto",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Sections of a page as two-line rows: title and type. */
function Sections({
  name,
  page,
  value,
  choose,
}: {
  name: string;
  page: Page | undefined;
  value: string;
  choose: (anchor: string) => void;
}) {
  const list = sectionsOf(page);
  return (
    <Rows label="Sección" tall>
      {list.map((s) => (
        <label key={s.anchor} className={row}>
          <input
            type="radio"
            name={name}
            className="mt-1"
            checked={value === s.anchor}
            onChange={() => choose(s.anchor)}
          />
          <span className="min-w-0">
            <span className="block truncate">{s.title}</span>
            <span className="block text-xs text-panel-gray">
              {s.type}
              {s.hidden ? " · oculta en el sitio" : ""}
            </span>
          </span>
        </label>
      ))}
    </Rows>
  );
}

export function ActionControl({
  value,
  change,
  types,
  currentPage,
  label = "Qué hace",
  dropdown,
}: {
  value: string;
  change: (v: string) => void;
  /** What this button can do */
  types: ActionKind[];
  /** The button's page (for «bajar a una sección de esta página») */
  currentPage?: Page;
  label?: string;
  /** Menu buttons: they can also be a dropdown (whoever uses it handles that) */
  dropdown?: {
    active: boolean;
    choose: () => void;
    editor: ReactNode;
  };
}) {
  const e = useEditor();
  const id = useId();
  const isDropdown = !!dropdown?.active;
  const type = actionKind(value);
  const [external, setExternal] = useState(type === "externo" ? value : "");
  const problem = isDropdown ? null : actionProblem(value, e.docs, currentPage);
  const [route, anchor = ""] = value.split("#");
  const destinationPage = DESTINATIONS().find((p) => p.route === route);
  const messages = (
    e.docs[config().sharedInfo.docId] as { mensajes?: Record<string, string> }
  )?.mensajes;
  const own = value.startsWith(`whatsapp:${CUSTOM_MESSAGE}`);

  const chooseType = (t: ActionKind) => {
    if (!isDropdown && t === type) return;
    if (t === "pagina") change("/");
    else if (t === "seccion")
      change(`#${sectionsOf(currentPage)[0]?.anchor ?? ""}`);
    else if (t === "externo") {
      setExternal("");
      change("https://");
    } else if (t === "contacto") change(firstContact());
    else change(`whatsapp:${firstMessage()}`);
  };
  // Without contacts or shared messages in the configuration, there is nothing to choose there
  const offered = types.filter(
    (t) =>
      t === type ||
      (t === "contacto"
        ? Object.keys(CONTACTS()).length > 0
        : t === "whatsapp"
          ? config().whatsappMessages.keys.length > 0
          : true),
  );
  const options = [...offered, ...(dropdown ? (["desplegable"] as const) : [])];

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">{label}</legend>

      {/* What the button will do, in one sentence */}
      <p
        className={cn(
          "rounded-md px-3 py-2 text-sm",
          problem
            ? "bg-panel-error/10 text-panel-error"
            : "bg-panel-sheet font-medium",
        )}
        aria-live="polite"
      >
        {isDropdown
          ? "Abre una lista de opciones"
          : actionSummary(value, e.docs, currentPage)}
      </p>

      {options.length > 1 && (
        <div
          role="radiogroup"
          aria-label={`${label}: tipo de acción`}
          className="flex flex-col gap-1"
        >
          {options.map((t) => {
            const { name, help, Icon } = OPTIONS[t];
            const active =
              t === "desplegable" ? isDropdown : !isDropdown && t === type;
            return (
              <label
                key={t}
                className={cn(
                  "flex cursor-pointer items-start gap-2 rounded-md border px-2 py-2 text-sm",
                  active
                    ? "border-panel-ink bg-white"
                    : "border-panel-line hover:bg-panel-sheet",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-tipo`}
                  className="mt-1"
                  checked={active}
                  onChange={() =>
                    t === "desplegable" ? dropdown?.choose() : chooseType(t)
                  }
                />
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="block font-medium">{name}</span>
                  <span className="block text-xs text-panel-gray">{help}</span>
                </span>
              </label>
            );
          })}
        </div>
      )}

      {isDropdown && dropdown?.editor}

      {!isDropdown && type === "pagina" && (
        <>
          <Rows label="Página">
            {DESTINATIONS().map((p) => (
              <label key={p.id} className={row}>
                <input
                  type="radio"
                  name={`${id}-pagina`}
                  className="mt-1"
                  checked={route === p.route}
                  onChange={() => change(p.route)}
                />
                {p.name}
              </label>
            ))}
          </Rows>
          {destinationPage && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!anchor}
                  onChange={(ev) =>
                    change(
                      ev.target.checked
                        ? `${route}#${sectionsOf(e.docs[destinationPage.id] as Page)[0]?.anchor ?? ""}`
                        : route,
                    )
                  }
                />
                Bajar a una sección de esa página
              </label>
              {anchor && (
                <Sections
                  name={`${id}-seccion`}
                  page={e.docs[destinationPage.id] as Page}
                  value={anchor}
                  choose={(a) => change(`${route}#${a}`)}
                />
              )}
            </>
          )}
        </>
      )}

      {!isDropdown && type === "seccion" && (
        <Sections
          name={`${id}-seccion`}
          page={currentPage}
          value={value.slice(1)}
          choose={(a) => change(`#${a}`)}
        />
      )}

      {!isDropdown && type === "externo" && (
        <div>
          <label
            htmlFor={`${id}-url`}
            className="mb-1 block text-xs font-medium text-panel-gray"
          >
            Dirección
          </label>
          <input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            placeholder={config().copy.externalLinkExample}
            value={external || (value === "https://" ? "" : value)}
            onChange={(ev) => {
              setExternal(ev.target.value);
              change(asLink(ev.target.value));
            }}
            onBlur={() => setExternal(normalizeUrl(external || value))}
            className={entry}
          />
          <p className="mt-1 text-xs text-panel-gray">
            {domainOf(value)
              ? "Se abre en otra pestaña."
              : `Por ejemplo: ${config().copy.externalLinkExample} (se agrega https:// solo).`}
          </p>
        </div>
      )}

      {!isDropdown && type === "whatsapp" && (
        <Rows label="Mensaje">
          {config().whatsappMessages.keys.map((m) => (
            <label key={m} className={row}>
              <input
                type="radio"
                name={`${id}-mensaje`}
                className="mt-1"
                checked={value === `whatsapp:${m}`}
                onChange={() => change(`whatsapp:${m}`)}
              />
              <span className="min-w-0">
                <span className="block">{MESSAGE_NAMES()[m]}</span>
                {messages?.[m] && (
                  <span className="line-clamp-2 text-xs text-panel-gray">
                    «{messages[m]}»
                  </span>
                )}
              </span>
            </label>
          ))}
          <label className={row}>
            <input
              type="radio"
              name={`${id}-mensaje`}
              className="mt-1"
              checked={own}
              onChange={() =>
                // Starts with the text of the message it had, so it is not typed from scratch
                change(
                  `whatsapp:${CUSTOM_MESSAGE}${
                    messages?.[value.slice(9)] ??
                    messages?.[config().whatsappMessages.keys[0]] ??
                    ""
                  }`,
                )
              }
            />
            <span className="min-w-0">
              <span className="block">Mensaje propio</span>
              <span className="text-xs text-panel-gray">
                Escribe uno solo para este botón
              </span>
            </span>
          </label>
        </Rows>
      )}
      {!isDropdown && own && (
        <CustomMessage
          value={value.slice(`whatsapp:${CUSTOM_MESSAGE}`.length)}
          change={(text) => change(`whatsapp:${CUSTOM_MESSAGE}${text}`)}
        />
      )}

      {!isDropdown && type === "contacto" && (
        <Rows label="Abre">
          {Object.entries(CONTACTS()).map(([v, name]) => (
            <label key={v} className={row}>
              <input
                type="radio"
                name={`${id}-contacto`}
                className="mt-1"
                checked={value === v}
                onChange={() => change(v)}
              />
              {name}
            </label>
          ))}
        </Rows>
      )}

      {problem && (
        <p role="alert" className="text-xs text-panel-error">
          {problem}
        </p>
      )}
    </fieldset>
  );
}
