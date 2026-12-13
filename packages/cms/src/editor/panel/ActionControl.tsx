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
import { CUSTOM_MESSAGE as PROPIO } from "../../schema/fields.ts";
import { config } from "../config.ts";
import type { Page as Pagina } from "../model.ts";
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

const OPCIONES: Record<
  ActionKind | "desplegable",
  { nombre: string; ayuda: string; Icono: typeof FileText }
> = {
  pagina: {
    nombre: "Ir a una página",
    ayuda: "Una página del sitio y, si quieres, una de sus secciones",
    Icono: FileText,
  },
  seccion: {
    nombre: "Bajar a una sección",
    ayuda: "Se queda en esta página y baja hasta ella",
    Icono: ArrowDownToLine,
  },
  externo: {
    nombre: "Abrir un enlace externo",
    ayuda: "Otra web, en otra pestaña",
    Icono: ExternalLink,
  },
  whatsapp: {
    nombre: "Abrir WhatsApp",
    ayuda: "Con uno de los mensajes de la información general",
    Icono: MessageCircle,
  },
  contacto: {
    nombre: "Correo o Facebook",
    ayuda: "Los de la información compartida",
    Icono: Mail,
  },
  desplegable: {
    nombre: "Desplegable",
    ayuda: "Abre una lista de hasta 4 opciones",
    Icono: ChevronsUpDown,
  },
};

const fila =
  "flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-panel-sheet has-[:checked]:bg-panel-highlight/40";
const entrada =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";

/** List of radio options in rows (pages, sections, messages). */
function Filas({
  etiqueta,
  children,
  alta,
}: {
  etiqueta: string;
  children: ReactNode;
  alta?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta}>
      <p className="mb-1 text-xs font-medium text-panel-gray">{etiqueta}</p>
      <div
        className={cn(
          "flex flex-col rounded-md border border-panel-line p-1",
          alta && "max-h-60 overflow-y-auto",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Sections of a page as two-line rows: title and type. */
function Secciones({
  nombre,
  pagina,
  valor,
  elegir,
}: {
  nombre: string;
  pagina: Pagina | undefined;
  valor: string;
  elegir: (ancla: string) => void;
}) {
  const lista = sectionsOf(pagina);
  return (
    <Filas etiqueta="Sección" alta>
      {lista.map((s) => (
        <label key={s.ancla} className={fila}>
          <input
            type="radio"
            name={nombre}
            className="mt-1"
            checked={valor === s.ancla}
            onChange={() => elegir(s.ancla)}
          />
          <span className="min-w-0">
            <span className="block truncate">{s.titulo}</span>
            <span className="block text-xs text-panel-gray">
              {s.tipo}
              {s.oculta ? " · oculta en el sitio" : ""}
            </span>
          </span>
        </label>
      ))}
    </Filas>
  );
}

export function ActionControl({
  valor,
  cambiar,
  tipos,
  paginaActual,
  etiqueta = "Qué hace",
  desplegable,
}: {
  valor: string;
  cambiar: (v: string) => void;
  /** What this button can do */
  tipos: ActionKind[];
  /** The button's page (for «bajar a una sección de esta página») */
  paginaActual?: Pagina;
  etiqueta?: string;
  /** Menu buttons: they can also be a dropdown (whoever uses it handles that) */
  desplegable?: {
    activo: boolean;
    elegir: () => void;
    editor: ReactNode;
  };
}) {
  const e = useEditor();
  const id = useId();
  const esDesplegable = !!desplegable?.activo;
  const tipo = actionKind(valor);
  const [externo, setExterno] = useState(tipo === "externo" ? valor : "");
  const problema = esDesplegable
    ? null
    : actionProblem(valor, e.docs, paginaActual);
  const [ruta, ancla = ""] = valor.split("#");
  const paginaDestino = DESTINATIONS().find((p) => p.ruta === ruta);
  const mensajes = (
    e.docs[config().sharedInfo.docId] as { mensajes?: Record<string, string> }
  )?.mensajes;
  const propio = valor.startsWith(`whatsapp:${PROPIO}`);

  const elegirTipo = (t: ActionKind) => {
    if (!esDesplegable && t === tipo) return;
    if (t === "pagina") cambiar("/");
    else if (t === "seccion")
      cambiar(`#${sectionsOf(paginaActual)[0]?.ancla ?? ""}`);
    else if (t === "externo") {
      setExterno("");
      cambiar("https://");
    } else if (t === "contacto") cambiar("contacto:correo");
    else cambiar("whatsapp:general");
  };
  const opciones = [
    ...tipos,
    ...(desplegable ? (["desplegable"] as const) : []),
  ];

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">{etiqueta}</legend>

      {/* What the button will do, in one sentence */}
      <p
        className={cn(
          "rounded-md px-3 py-2 text-sm",
          problema
            ? "bg-panel-error/10 text-panel-error"
            : "bg-panel-sheet font-medium",
        )}
        aria-live="polite"
      >
        {esDesplegable
          ? "Abre una lista de opciones"
          : actionSummary(valor, e.docs, paginaActual)}
      </p>

      {opciones.length > 1 && (
        <div
          role="radiogroup"
          aria-label={`${etiqueta}: tipo de acción`}
          className="flex flex-col gap-1"
        >
          {opciones.map((t) => {
            const { nombre, ayuda, Icono } = OPCIONES[t];
            const activa =
              t === "desplegable"
                ? esDesplegable
                : !esDesplegable && t === tipo;
            return (
              <label
                key={t}
                className={cn(
                  "flex cursor-pointer items-start gap-2 rounded-md border px-2 py-2 text-sm",
                  activa
                    ? "border-panel-ink bg-white"
                    : "border-panel-line hover:bg-panel-sheet",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-tipo`}
                  className="mt-1"
                  checked={activa}
                  onChange={() =>
                    t === "desplegable" ? desplegable?.elegir() : elegirTipo(t)
                  }
                />
                <Icono aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="block font-medium">{nombre}</span>
                  <span className="block text-xs text-panel-gray">{ayuda}</span>
                </span>
              </label>
            );
          })}
        </div>
      )}

      {esDesplegable && desplegable?.editor}

      {!esDesplegable && tipo === "pagina" && (
        <>
          <Filas etiqueta="Página">
            {DESTINATIONS().map((p) => (
              <label key={p.id} className={fila}>
                <input
                  type="radio"
                  name={`${id}-pagina`}
                  className="mt-1"
                  checked={ruta === p.ruta}
                  onChange={() => cambiar(p.ruta)}
                />
                {p.nombre}
              </label>
            ))}
          </Filas>
          {paginaDestino && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!ancla}
                  onChange={(ev) =>
                    cambiar(
                      ev.target.checked
                        ? `${ruta}#${sectionsOf(e.docs[paginaDestino.id] as Pagina)[0]?.ancla ?? ""}`
                        : ruta,
                    )
                  }
                />
                Bajar a una sección de esa página
              </label>
              {ancla && (
                <Secciones
                  nombre={`${id}-seccion`}
                  pagina={e.docs[paginaDestino.id] as Pagina}
                  valor={ancla}
                  elegir={(a) => cambiar(`${ruta}#${a}`)}
                />
              )}
            </>
          )}
        </>
      )}

      {!esDesplegable && tipo === "seccion" && (
        <Secciones
          nombre={`${id}-seccion`}
          pagina={paginaActual}
          valor={valor.slice(1)}
          elegir={(a) => cambiar(`#${a}`)}
        />
      )}

      {!esDesplegable && tipo === "externo" && (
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
            value={externo || (valor === "https://" ? "" : valor)}
            onChange={(ev) => {
              setExterno(ev.target.value);
              cambiar(asLink(ev.target.value));
            }}
            onBlur={() => setExterno(normalizeUrl(externo || valor))}
            className={entrada}
          />
          <p className="mt-1 text-xs text-panel-gray">
            {domainOf(valor)
              ? "Se abre en otra pestaña."
              : `Por ejemplo: ${config().copy.externalLinkExample} (se agrega https:// solo).`}
          </p>
        </div>
      )}

      {!esDesplegable && tipo === "whatsapp" && (
        <Filas etiqueta="Mensaje">
          {config().whatsappMessages.keys.map((m) => (
            <label key={m} className={fila}>
              <input
                type="radio"
                name={`${id}-mensaje`}
                className="mt-1"
                checked={valor === `whatsapp:${m}`}
                onChange={() => cambiar(`whatsapp:${m}`)}
              />
              <span className="min-w-0">
                <span className="block">{MESSAGE_NAMES()[m]}</span>
                {mensajes?.[m] && (
                  <span className="line-clamp-2 text-xs text-panel-gray">
                    «{mensajes[m]}»
                  </span>
                )}
              </span>
            </label>
          ))}
          <label className={fila}>
            <input
              type="radio"
              name={`${id}-mensaje`}
              className="mt-1"
              checked={propio}
              onChange={() =>
                // Starts with the text of the message it had, so it is not typed from scratch
                cambiar(
                  `whatsapp:${PROPIO}${
                    mensajes?.[valor.slice(9)] ??
                    mensajes?.[config().whatsappMessages.keys[0]] ??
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
        </Filas>
      )}
      {!esDesplegable && propio && (
        <CustomMessage
          valor={valor.slice(`whatsapp:${PROPIO}`.length)}
          cambiar={(texto) => cambiar(`whatsapp:${PROPIO}${texto}`)}
        />
      )}

      {!esDesplegable && tipo === "contacto" && (
        <Filas etiqueta="Abre">
          {Object.entries(CONTACTS()).map(([v, nombre]) => (
            <label key={v} className={fila}>
              <input
                type="radio"
                name={`${id}-contacto`}
                className="mt-1"
                checked={valor === v}
                onChange={() => cambiar(v)}
              />
              {nombre}
            </label>
          ))}
        </Filas>
      )}

      {problema && (
        <p role="alert" className="text-xs text-panel-error">
          {problema}
        </p>
      )}
    </fieldset>
  );
}
