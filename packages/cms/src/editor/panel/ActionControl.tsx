/**
 * «Qué hace» of a button (the `destino` schema). At the top, a sentence with what it will do («Lleva a
 * Conócenos › Valores»). Below, the actions that button accepts as visible options and, depending on
 * the chosen one, where to: the pages, the sections (on two lines: title and type), the link's address
 * or the WhatsApp message with its text. Only existing pages are offered: the panel does not create pages.
 */
import { useState, type ReactNode } from "react";
import {
  Checkbox,
  FieldError,
  Radio,
  RadioGroup,
  TextField,
} from "@majornutcracker/design-system-react";
import {
  IconArrowBarToDown,
  IconExternalLink,
  IconFileText,
  IconMail,
  IconMessageCircle,
  IconSelector,
} from "@tabler/icons-react";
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
  { name: string; help: string; Icon: typeof IconFileText }
> = {
  pagina: {
    name: "Ir a una página",
    help: "Una página del sitio y, si quieres, una de sus secciones",
    Icon: IconFileText,
  },
  seccion: {
    name: "Bajar a una sección",
    help: "Se queda en esta página y baja hasta ella",
    Icon: IconArrowBarToDown,
  },
  externo: {
    name: "Abrir un enlace externo",
    help: "Otra web, en otra pestaña",
    Icon: IconExternalLink,
  },
  whatsapp: {
    name: "Abrir WhatsApp",
    help: "Con uno de los mensajes de la información general",
    Icon: IconMessageCircle,
  },
  contacto: {
    name: "Correo o Facebook",
    help: "Los de la información compartida",
    Icon: IconMail,
  },
  desplegable: {
    name: "Desplegable",
    help: "Abre una lista de hasta 4 opciones",
    Icon: IconSelector,
  },
};

/** What a WhatsApp destination starts with, and the row to write a message only for this button. */
const WHATSAPP = "whatsapp:";
const OWN_MESSAGE = `${WHATSAPP}${CUSTOM_MESSAGE}`;

/** The usual one of the options, or the first the site has. */
const usual = (keys: readonly string[], wanted: string) =>
  keys.includes(wanted) ? wanted : (keys[0] ?? wanted);
const firstContact = () => usual(Object.keys(CONTACTS()), "contacto:correo");
const firstMessage = () => usual(config().whatsappMessages.keys, "general");

/** List of radio options in rows (pages, sections, messages). */
function Rows({
  label,
  value,
  choose,
  children,
  tall,
}: {
  label: string;
  /** The value of the chosen row */
  value: string;
  choose: (value: string) => void;
  children: ReactNode;
  tall?: boolean;
}) {
  return (
    <RadioGroup
      size="sm"
      variant="row"
      label={label}
      value={value}
      onValueChange={choose}
    >
      <div
        className={cn(
          "flex flex-col gap-0.5 rounded-lg border border-panel-line p-1",
          tall && "max-h-60 overflow-y-auto",
        )}
      >
        {children}
      </div>
    </RadioGroup>
  );
}

/** Sections of a page as two-line rows: title and type. */
function Sections({
  page,
  value,
  choose,
}: {
  page: Page | undefined;
  value: string;
  choose: (anchor: string) => void;
}) {
  return (
    <Rows label="Sección" value={value} choose={choose} tall>
      {sectionsOf(page).map((s) => (
        <Radio
          key={s.anchor}
          value={s.anchor}
          label={s.title}
          help={`${s.type}${s.hidden ? " · oculta en el sitio" : ""}`}
        />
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
        <RadioGroup
          size="sm"
          variant="card"
          label={`${label}: tipo de acción`}
          hideLabel
          value={isDropdown ? "desplegable" : type}
          onValueChange={(t) =>
            t === "desplegable"
              ? dropdown?.choose()
              : chooseType(t as ActionKind)
          }
        >
          {options.map((t) => {
            const { name, help, Icon } = OPTIONS[t];
            return (
              <Radio
                key={t}
                value={t}
                label={
                  <span className="flex items-center gap-2 font-medium">
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {name}
                  </span>
                }
                help={help}
              />
            );
          })}
        </RadioGroup>
      )}

      {isDropdown && dropdown?.editor}

      {!isDropdown && type === "pagina" && (
        <>
          <Rows label="Página" value={route} choose={change}>
            {DESTINATIONS().map((p) => (
              <Radio key={p.id} value={p.route} label={p.name} />
            ))}
          </Rows>
          {destinationPage && (
            <>
              <Checkbox
                size="sm"
                checked={!!anchor}
                onChange={(ev) =>
                  change(
                    ev.target.checked
                      ? `${route}#${sectionsOf(e.docs[destinationPage.id] as Page)[0]?.anchor ?? ""}`
                      : route,
                  )
                }
                label="Bajar a una sección de esa página"
              />
              {anchor && (
                <Sections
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
          page={currentPage}
          value={value.slice(1)}
          choose={(a) => change(`#${a}`)}
        />
      )}

      {!isDropdown && type === "externo" && (
        <TextField
          size="sm"
          label="Dirección"
          type="url"
          inputMode="url"
          placeholder={config().copy.externalLinkExample}
          help={
            domainOf(value)
              ? "Se abre en otra pestaña."
              : `Por ejemplo: ${config().copy.externalLinkExample} (se agrega https:// solo).`
          }
          value={external || (value === "https://" ? "" : value)}
          onChange={(ev) => {
            setExternal(ev.target.value);
            change(asLink(ev.target.value));
          }}
          onBlur={() => setExternal(normalizeUrl(external || value))}
        />
      )}

      {!isDropdown && type === "whatsapp" && (
        <Rows
          label="Mensaje"
          value={own ? OWN_MESSAGE : value.slice(WHATSAPP.length)}
          choose={(m) =>
            change(
              m === OWN_MESSAGE
                ? // Starts with the text of the message it had, so it is not typed from scratch
                  `${WHATSAPP}${CUSTOM_MESSAGE}${
                    messages?.[value.slice(WHATSAPP.length)] ??
                    messages?.[config().whatsappMessages.keys[0]] ??
                    ""
                  }`
                : `${WHATSAPP}${m}`,
            )
          }
        >
          {config().whatsappMessages.keys.map((m) => (
            <Radio
              key={m}
              value={m}
              label={MESSAGE_NAMES()[m]}
              help={
                messages?.[m] && (
                  <span className="line-clamp-2">«{messages[m]}»</span>
                )
              }
            />
          ))}
          <Radio
            value={OWN_MESSAGE}
            label="Mensaje propio"
            help="Escribe uno solo para este botón"
          />
        </Rows>
      )}
      {!isDropdown && own && (
        <CustomMessage
          value={value.slice(`whatsapp:${CUSTOM_MESSAGE}`.length)}
          change={(text) => change(`whatsapp:${CUSTOM_MESSAGE}${text}`)}
        />
      )}

      {!isDropdown && type === "contacto" && (
        <Rows label="Abre" value={value} choose={change}>
          {Object.entries(CONTACTS()).map(([v, name]) => (
            <Radio key={v} value={v} label={name} />
          ))}
        </Rows>
      )}

      <FieldError>{problem}</FieldError>
    </fieldset>
  );
}
