/**
 * Settings of the selected section: its identifier (the anchor), which optional parts show, what is
 * not visible text (where a button leads, which WhatsApp message it sends, the icon of an element of a
 * basic type, the description of a photo) and the fields to fix.
 */
import { useEffect, useId, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  CUSTOM_MESSAGE as PROPIO,
  isCustomMessage as esPropio,
} from "../../schema/fields.ts";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import type { Page as Pagina, Section as Seccion } from "../model.ts";
import { fieldLabel } from "../labels.ts";
import { goTo, useEditor } from "../store.ts";
import { getAt } from "../paths.ts";
import { documentName } from "../documents.ts";
import {
  withVariant,
  elementOf,
  isHidden,
  notApplicable,
  elementParts,
  optionalParts as partesOpcionales,
  idProblem,
  VARIANTS,
  variantOf,
} from "../sections.ts";
import { PhotoPicker } from "./PhotoPicker.tsx";
import { SidePanel } from "./SidePanel.tsx";
import { IconPicker } from "./IconPicker.tsx";
import { ActionControl } from "./ActionControl.tsx";
import { Segments } from "./Segments.tsx";
import { CustomMessage } from "./CustomMessage.tsx";

type Tipo =
  | "destino"
  | "mensaje"
  | "icono"
  | "alineacion"
  | "alt"
  | "opcion"
  | "foto"
  | "ancho";
type Ajuste = { ruta: string; tipo: Tipo };

/** Keys that never show: identifiers and design of the templates. */
const NUNCA = () => new Set(config().sections.hiddenKeys);

/** Walks the section and gathers its settings, with the path relative to the section. */
function recolectar(v: unknown, ruta: string, basica: boolean, out: Ajuste[]) {
  if (Array.isArray(v)) {
    v.forEach((x, i) =>
      recolectar(x, ruta ? `${ruta}.${i}` : String(i), basica, out),
    );
    return out;
  }
  if (!v || typeof v !== "object") return out;
  for (const [k, x] of Object.entries(v)) {
    if (NUNCA().has(k)) continue;
    const r = ruta ? `${ruta}.${k}` : k;
    if (k === "foto") {
      // The photo is chosen from the catalog; its description, separately
      out.push({ ruta: typeof x === "string" ? r : `${r}.id`, tipo: "foto" });
      if (typeof x === "object") recolectar(x, r, basica, out);
    } else if ((k === "destino" || k === "ruta") && typeof x === "string")
      out.push({ ruta: r, tipo: "destino" });
    else if (k === "mensaje" && typeof x === "string")
      out.push({ ruta: r, tipo: "mensaje" });
    else if (k === "icono" && typeof x === "string") {
      if (basica) out.push({ ruta: r, tipo: "icono" });
    } else if (k === "alt") out.push({ ruta: r, tipo: "alt" });
    else if (typeof x === "boolean") out.push({ ruta: r, tipo: "opcion" });
    else recolectar(x, r, basica, out);
  }
  return out;
}

/** Settings that are not in the content while they have their default value: the alignment. */
function conExtras(tipo: string, ajustes: Ajuste[]): Ajuste[] {
  return config().sections.withAlignment.includes(tipo)
    ? [{ ruta: "alineacion", tipo: "alineacion" }, ...ajustes]
    : ajustes;
}

/** Name of each element of a list, in singular. */
const UNO = () => config().labels.items;
/** Name of a setting by its last key */
const FINAL = () => config().labels.settings;

/** «items.2.icono» → «Elemento 3 · Ícono»; «boton.destino» → «Botón · Lleva a». */
function nombreCampo(ruta: string, tipo?: Tipo) {
  const p = ruta.split(".");
  const partes: string[] = [];
  p.forEach((k, i) => {
    if (/^\d+$/.test(k)) return;
    const n = p[i + 1];
    if (n !== undefined && /^\d+$/.test(n))
      partes.push(`${UNO()[k] ?? fieldLabel(k)} ${Number(n) + 1}`);
    else if (i === p.length - 1)
      partes.push(
        tipo === "opcion" && config().labels.options[k]
          ? config().labels.options[k]
          : (FINAL()[k] ?? fieldLabel(k)),
      );
    else partes.push(config().labels.parents[k] ?? fieldLabel(k));
  });
  return partes.join(" · ");
}

const entrada =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";

function Fila({
  ajuste,
  docId,
  base,
  pagina,
  relativo,
}: {
  ajuste: Ajuste;
  docId: string;
  base: string;
  pagina: Pagina;
  /** In the view of an element (`items.2`), the labels go without its name */
  relativo?: string;
}) {
  const e = useEditor();
  /** Name of the field; inside an element, without the element's name */
  const nc = (r: string, t?: Tipo) =>
    relativo && r.startsWith(`${relativo}.`)
      ? nombreCampo(r.slice(relativo.length + 1), t)
      : relativo === r
        ? ""
        : nombreCampo(r, t);
  const id = useId();
  const ruta = `${base}.${ajuste.ruta}`;
  const valor = getAt(e.docs[docId], ruta);
  const cambiar = (v: unknown) =>
    window.editor!.fijar(docId, ruta, v as string);
  const error = e.errores[docId]
    ?.filter((x) => x.ruta === ruta)
    .map((x) => x.mensaje)
    .join(" · ");
  const titulo = nc(ajuste.ruta, ajuste.tipo);

  if (ajuste.tipo === "destino")
    return (
      <div>
        <ActionControl
          etiqueta={titulo}
          valor={String(valor)}
          cambiar={cambiar}
          paginaActual={pagina}
          // Service cards lead to a page; buttons can do any of the four things
          tipos={
            ajuste.ruta.endsWith(".ruta")
              ? ["pagina"]
              : ["pagina", "seccion", "externo", "whatsapp", "contacto"]
          }
        />
        {error && (
          <p role="alert" className="mt-1 text-xs text-panel-error">
            {error}
          </p>
        )}
      </div>
    );

  if (ajuste.tipo === "foto") {
    const tipo = (getAt(e.docs[docId], base) as { tipo: string }).tipo;
    return (
      <PhotoPicker
        etiqueta={nc(ajuste.ruta.replace(/\.id$/, "")) || "Foto"}
        valor={String(valor)}
        tipo={tipo}
        cambiar={cambiar}
      />
    );
  }

  if (ajuste.tipo === "ancho") {
    // How many grid columns the card spans: never more than the grid
    const columnas = (getAt(e.docs[docId], base) as { columnas: number })
      .columnas;
    const n = Math.min(Number(valor ?? 1), columnas);
    return (
      <Segments
        etiqueta={
          relativo
            ? "Columnas que ocupa"
            : `${nc(ajuste.ruta.replace(/\.ancho$/, ""))}: columnas que ocupa`
        }
        valor={String(n)}
        cambiar={(v) => cambiar(v === "1" ? undefined : Number(v))}
        opciones={Array.from({ length: columnas }, (_, i) => ({
          valor: String(i + 1),
          nombre: String(i + 1),
          muestra: null,
        }))}
      />
    );
  }

  if (ajuste.tipo === "icono")
    return (
      <IconPicker etiqueta={titulo} valor={String(valor)} cambiar={cambiar} />
    );

  if (ajuste.tipo === "alineacion")
    return (
      <Segments
        etiqueta={titulo}
        valor={(valor as string) ?? "izquierda"}
        // On the left is the usual: the field is removed
        cambiar={(v) => cambiar(v === "izquierda" ? undefined : v)}
        opciones={[
          {
            valor: "izquierda",
            nombre: "Izquierda",
            muestra: <AlignLeft aria-hidden className="size-4" />,
          },
          {
            valor: "centro",
            nombre: "Centro",
            muestra: <AlignCenter aria-hidden className="size-4" />,
          },
        ]}
      />
    );

  if (ajuste.tipo === "opcion")
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={valor === true}
          onChange={(ev) => cambiar(ev.target.checked)}
        />
        {titulo}
      </label>
    );

  const mensajes = (
    e.docs[config().sharedInfo.docId] as { mensajes?: Record<string, string> }
  )?.mensajes;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {titulo}
      </label>
      {ajuste.tipo === "mensaje" && (
        <>
          <select
            id={id}
            value={esPropio(String(valor)) ? "propio" : String(valor)}
            onChange={(ev) =>
              cambiar(
                ev.target.value === "propio"
                  ? // Starts with the text of the message it had, so it is not typed from scratch
                    `${PROPIO}${mensajes?.[String(valor)] ?? mensajes?.[config().whatsappMessages.keys[0]] ?? ""}`
                  : ev.target.value,
              )
            }
            className={entrada}
          >
            {config().whatsappMessages.keys.map((m) => (
              <option key={m} value={m}>
                {config().whatsappMessages.names[m]}
              </option>
            ))}
            <option value="propio">Mensaje propio (solo este botón)</option>
          </select>
          {esPropio(String(valor)) ? (
            <div className="mt-2">
              <CustomMessage
                valor={String(valor).slice(PROPIO.length)}
                cambiar={(texto) => cambiar(`${PROPIO}${texto}`)}
              />
            </div>
          ) : (
            mensajes?.[String(valor)] && (
              <p className="mt-1 text-xs text-panel-gray">
                «{mensajes[String(valor)]}»
              </p>
            )
          )}
        </>
      )}
      {ajuste.tipo === "alt" && (
        <textarea
          id={id}
          rows={2}
          value={String(valor ?? "")}
          onChange={(ev) => cambiar(ev.target.value)}
          className={entrada}
        />
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-panel-error">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The section's identifier: it is its anchor (#id), where buttons scroll to. Changing it updates the
 * buttons and links that lead to it, in every document.
 */
function IdSeccion({ docId, indice }: { docId: string; indice: number }) {
  const e = useEditor();
  const id = useId();
  const pagina = e.docs[docId] as Pagina;
  const actual = pagina.secciones[indice].id;
  const [valor, setValor] = useState(actual);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    setValor(actual);
    setAviso(null);
  }, [actual, docId, indice]);
  const otros = pagina.secciones
    .filter((_, j) => j !== indice)
    .map((s) => s.id);
  const problema = valor === actual ? null : idProblem(valor, otros);
  const guardar = () => {
    if (valor === actual || problema) return;
    const cambiados = window.editor!.renombrar(docId, indice, valor);
    setAviso(
      cambiados.length
        ? `También se actualizaron los enlaces de: ${cambiados.map(documentName).join(", ")}.`
        : null,
    );
  };
  return (
    <div className="mt-4 flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        Identificador
      </label>
      <div className="flex items-center rounded-md border border-panel-line bg-white px-2 focus-within:ring-2 focus-within:ring-panel-highlight">
        <span aria-hidden className="text-sm text-panel-gray">
          #
        </span>
        <input
          id={id}
          value={valor}
          spellCheck={false}
          aria-invalid={problema ? true : undefined}
          aria-describedby={`${id}-ayuda`}
          onChange={(ev) => setValor(ev.target.value.trim().toLowerCase())}
          onBlur={guardar}
          onKeyDown={(ev) => {
            if (ev.key === "Enter") guardar();
            if (ev.key === "Escape") setValor(actual);
          }}
          className="no-ring min-w-0 flex-1 bg-transparent py-1.5 pl-0.5 text-sm"
        />
      </div>
      {problema ? (
        <p role="alert" className="text-xs text-panel-error">
          {problema}
        </p>
      ) : (
        <p id={`${id}-ayuda`} className="text-xs text-panel-gray">
          Los botones bajan a la sección con este nombre. Si lo cambias, se
          actualizan los que ya llevan aquí.
        </p>
      )}
      {aviso && (
        <p role="status" className="text-xs text-panel-gray">
          {aviso}
        </p>
      )}
    </div>
  );
}

/**
 * Optional parts («Mostrar»): unchecking hides the part on the site and keeps its text; «Quitar»
 * deletes it. A part the section does not have is added with an example text.
 */
function Partes({ docId, indice }: { docId: string; indice: number }) {
  const e = useEditor();
  const s = (e.docs[docId] as Pagina).secciones[indice];
  const base = `secciones.${indice}`;
  const p0 = window.editor!;
  const partes = partesOpcionales(
    s.tipo,
    variantOf(s),
    p0.ejemploCompleto(s.tipo, variantOf(s)),
  );
  if (!partes.length) return null;
  const p = window.editor!;
  const fijarOcultos = (l: string[]) =>
    p.fijar(docId, `${base}.ocultos`, l.length ? l : undefined);
  const ocultos = s.ocultos ?? [];
  return (
    <fieldset className="mt-4 flex min-w-0 flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">Mostrar</legend>
      {partes.map((o) => {
        const presente = getAt(s, o.campo) !== undefined;
        const oculta = isHidden(s, o.campo);
        return (
          <div key={o.campo} className="flex items-center gap-2 text-sm">
            <label className="flex flex-1 items-center gap-2 py-0.5">
              <input
                type="checkbox"
                checked={presente && !oculta}
                onChange={(ev) => {
                  if (!ev.target.checked) fijarOcultos([...ocultos, o.campo]);
                  else {
                    if (!presente)
                      p.fijar(
                        docId,
                        `${base}.${o.campo}`,
                        structuredClone(o.valor),
                      );
                    if (oculta)
                      fijarOcultos(ocultos.filter((c) => c !== o.campo));
                  }
                }}
              />
              {o.nombre}
              {oculta && (
                <span className="text-xs text-panel-gray">
                  · oculto, sin borrar
                </span>
              )}
            </label>
            {presente && !o.fija && (
              <button
                type="button"
                aria-label={`Quitar ${o.nombre.toLowerCase()}`}
                title="Borra esta parte y su texto"
                onClick={() => {
                  p.fijar(docId, `${base}.${o.campo}`, undefined);
                  if (oculta)
                    fijarOcultos(ocultos.filter((c) => c !== o.campo));
                }}
                className="rounded px-1.5 text-xs text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
              >
                Quitar
              </button>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * Design of the section: its style (the variants of the Icon list and the final Call to action), how
 * many columns it has on a computer (Icon grid and Benefits) and the order of the photo (Cover, Photo
 * and text).
 */
function Diseno({ docId, indice }: { docId: string; indice: number }) {
  const e = useEditor();
  const s = (e.docs[docId] as Pagina).secciones[indice];
  const variantes = VARIANTS()[s.tipo];
  const p = window.editor!;
  const base = `secciones.${indice}`;
  const variante = variantOf(s);
  // How many columns on a computer (types that do not choose go in a row, as many as elements)
  const c = config().sections.columns[s.tipo];
  const columnas = c
    ? {
        valor: s.columnas ?? c.default,
        opciones: c.options,
        defecto: c.default,
      }
    : null;
  // Order of the columns on a computer (on a phone, the content goes first)
  const lado = config().sections.photoSide[s.tipo];
  const orden = lado ? ((s.orden as string | undefined) ?? lado) : null;
  if (!variantes && !columnas && !orden) return null;
  return (
    <div className="mt-4 flex flex-col gap-4">
      {variantes && (
        <div>
          <label
            htmlFor={`${base}-variante`}
            className="mb-1 block text-sm font-medium"
          >
            Estilo
          </label>
          <select
            id={`${base}-variante`}
            value={variante}
            onChange={(ev) =>
              p.fijar(
                docId,
                base,
                withVariant(
                  s,
                  ev.target.value,
                  p.ejemplo(s.tipo, ev.target.value),
                ),
              )
            }
            className={entrada}
          >
            {variantes.map((v) => (
              <option key={v.valor} value={v.valor}>
                {v.nombre}
              </option>
            ))}
          </select>
        </div>
      )}
      {columnas && (
        <Segments
          etiqueta="Columnas en computadora"
          valor={String(columnas.valor)}
          cambiar={(v) =>
            p.fijar(
              docId,
              `${base}.columnas`,
              // The usual columns are not saved
              Number(v) === columnas.defecto ? undefined : Number(v),
            )
          }
          opciones={columnas.opciones.map((n) => ({
            valor: String(n),
            nombre: String(n),
            muestra: null,
          }))}
        />
      )}
      {orden && (
        <Segments
          etiqueta="En computadora, a la izquierda"
          valor={orden}
          cambiar={(v) =>
            p.fijar(
              docId,
              `${base}.orden`,
              // Each section's usual order is not saved
              v === lado ? undefined : v,
            )
          }
          opciones={[
            { valor: "contenido", nombre: "El texto", muestra: null },
            { valor: "foto", nombre: "La foto", muestra: null },
          ]}
        />
      )}
    </div>
  );
}

/**
 * Optional texts of an element: the title of a card, the subtitle of each check. Each one with its
 * action, «Agregar subtítulo» (with an example text) or «Quitar subtítulo» (with its text).
 */
function PartesElemento({
  docId,
  indice,
  elemento,
}: {
  docId: string;
  indice: number;
  elemento: string;
}) {
  const e = useEditor();
  const s = (e.docs[docId] as Pagina).secciones[indice];
  const partes = elementParts(s, elemento);
  if (!partes.length) return null;
  const base = `secciones.${indice}`;
  return (
    <div className="mt-4 flex min-w-0 flex-col">
      <h3 className="mb-1 text-sm font-medium">Textos opcionales</h3>
      <ul className="flex flex-col">
        {partes.map((o) => {
          const presente = getAt(s, o.campo) !== undefined;
          const accion = `${presente ? "Quitar" : "Agregar"} ${o.nombre.toLowerCase()}`;
          // Of an element inside the element (a check): named by its text
          const padre = o.campo.slice(0, o.campo.lastIndexOf("."));
          const dueno =
            padre !== elemento
              ? textoDe(getAt(s, padre)) ||
                nombreCampo(padre.slice(elemento.length + 1))
              : null;
          return (
            <li
              key={o.campo}
              className="flex items-center gap-2 border-b border-panel-line py-1.5 text-sm last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate">
                {dueno ?? o.nombre}
              </span>
              <button
                type="button"
                aria-label={dueno ? `${accion}: ${dueno}` : accion}
                onClick={() =>
                  window.editor!.fijar(
                    docId,
                    `${base}.${o.campo}`,
                    presente ? undefined : structuredClone(o.valor),
                  )
                }
                className={cn(
                  "shrink-0 rounded px-1.5 py-0.5 text-xs",
                  presente
                    ? "text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
                    : "font-medium text-panel-ink ring-1 ring-panel-line hover:bg-panel-sheet",
                )}
              >
                {presente ? accion : `＋ ${accion}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Lists of elements with fields of a section (`items`, `preguntas`, `columnas`…). */
const listasDe = (s: Seccion) =>
  Object.entries(s)
    .filter(
      ([k, v]) =>
        !NUNCA().has(k) &&
        Array.isArray(v) &&
        v.length > 0 &&
        v.every((x) => x && typeof x === "object" && !Array.isArray(x)),
    )
    .map(([k]) => k);

/**
 * «＋ Agregar pregunta»: copies the last element of the list (to type on top), chooses it and scrolls
 * the page to it. It does not show in lists of a fixed size or when the maximum is reached.
 */
function AgregarElemento({
  docId,
  indice,
  lista,
}: {
  docId: string;
  indice: number;
  lista: string;
}) {
  const e = useEditor();
  const s = (e.docs[docId] as Pagina).secciones[indice];
  const ruta = `secciones.${indice}.${lista}`;
  const total = ((s as unknown as Record<string, unknown[]>)[lista] ?? [])
    .length;
  const p = window.editor!;
  const { fija, max } = p.limites(docId, ruta);
  if (fija || !total) return null;
  const nombre = (UNO()[lista] ?? "elemento").toLowerCase();
  const lleno = total >= max;
  return (
    <button
      type="button"
      disabled={lleno}
      onClick={() => {
        p.duplicarItem(docId, ruta, total - 1);
        // The first text of the new element, to scroll the page to it
        const nuevo = p.valor(docId, `${ruta}.${total}`) as Record<
          string,
          unknown
        >;
        const texto = Object.keys(nuevo ?? {}).find(
          (k) =>
            typeof nuevo[k] === "string" && !NUNCA().has(k) && k !== "icono",
        );
        goTo(docId, texto ? `${ruta}.${total}.${texto}` : ruta);
        p.seleccionar({ docId, indice, elemento: `${lista}.${total}` });
      }}
      className="mt-2 w-full rounded-md border border-dashed border-panel-line px-3 py-1.5 text-sm font-medium hover:bg-panel-sheet disabled:cursor-default disabled:opacity-50"
    >
      ＋ Agregar {nombre}
      {lleno && (
        <span className="font-normal text-panel-gray"> · máximo {max}</span>
      )}
    </button>
  );
}

/** The text that names an element (its title, name, text or question), without the highlight. */
function textoDe(v: unknown) {
  const x =
    v && typeof v === "object"
      ? ((v as Record<string, unknown>).titulo ??
        (v as Record<string, unknown>).nombre ??
        (v as Record<string, unknown>).texto ??
        (v as Record<string, unknown>).pregunta)
      : undefined;
  return typeof x === "string" ? x.replace(/\*\*/g, "") : "";
}

/** Name of an element: «Elemento 2 · Confianza», «Botón». */
function nombreElemento(s: Seccion, elemento: string) {
  const v = getAt(s, elemento) as Record<string, unknown> | string | undefined;
  const texto =
    v && typeof v === "object"
      ? (v.titulo ?? v.nombre ?? v.texto ?? v.pregunta)
      : undefined;
  const nombre = nombreCampo(elemento);
  return typeof texto === "string" && texto
    ? `${nombre} · ${texto.replace(/\*\*/g, "")}`
    : nombre;
}

export function Settings() {
  const e = useEditor();
  const sel = e.seleccion;
  if (!sel) return null;
  const { Region, Widget, sections: propios } = config().settings;
  if ("region" in sel) return <Region docId={sel.docId} region={sel.region} />;
  if ("widget" in sel)
    return <Widget docId={sel.docId} widget={sel.widget} tipo={sel.tipo} />;
  const pagina = e.docs[sel.docId] as Pagina;
  const s = pagina?.secciones?.[sel.indice];
  if (!s) return null;
  const base = `secciones.${sel.indice}`;
  // The type's own settings (the prices of a package, the date of a legal page)
  const Propios = propios[s.tipo];
  // Icons are chosen in basic types and in the cover
  const conIconos = true;
  // Without the fields that do not go with its variant (the photo of the final Call to action as a card).
  // Of Packages, only the prices (separately).
  const soloPropios = config().sections.ownSettingsOnly.includes(s.tipo);
  const ajustes = soloPropios
    ? []
    : conExtras(s.tipo, recolectar(s, "", conIconos, [])).filter(
        (a) => !notApplicable(s).includes(a.ruta.split(".")[0]),
      );
  // Cards that can span more than one column (Benefits)
  if (config().sections.itemWidth.includes(s.tipo))
    (s.items as unknown[]).forEach((_, i) =>
      ajustes.push({ ruta: `items.${i}.ancho`, tipo: "ancho" }),
    );
  // Two levels: the section (the general settings and the list of its elements) and an element, only its own
  const grupos = new Map<string, Ajuste[]>();
  const generales: Ajuste[] = [];
  // Every element of the section's lists is in «Elementos», even without settings (a question): that
  // way all of them show and are added from here
  const listas = soloPropios ? [] : listasDe(s);
  for (const k of listas)
    (s as unknown as Record<string, unknown[]>)[k].forEach((_, i) =>
      grupos.set(`${k}.${i}`, []),
    );
  for (const a of ajustes) {
    const el = elementOf(a.ruta);
    if (!el) generales.push(a);
    else grupos.set(el, [...(grupos.get(el) ?? []), a]);
  }
  // An element inside another (a check of a card) opens the outer one: its settings are there
  const elemento =
    [...grupos.keys()].find(
      (g) => sel.elemento === g || sel.elemento?.startsWith(`${g}.`),
    ) ?? null;
  const prefijo = elemento ? `${base}.${elemento}` : base;
  const errores = (e.errores[sel.docId] ?? []).filter(
    (x) => x.ruta === prefijo || x.ruta.startsWith(`${prefijo}.`),
  );
  const volver = () =>
    window.editor!.seleccionar({ docId: sel.docId, indice: sel.indice });

  return (
    <SidePanel
      etiqueta={elemento ? "Ajustes del elemento" : "Ajustes de la sección"}
    >
      {elemento ? (
        <>
          <button
            type="button"
            onClick={volver}
            className="-ml-1 flex items-center gap-1 rounded px-1 text-sm text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
          >
            <ChevronLeft aria-hidden className="size-4" /> Volver a la sección
          </button>
          <h2 className="mt-2 text-base font-semibold">
            {nombreElemento(s, elemento)}
          </h2>
          <p className="text-sm text-panel-gray">
            {config().sections.names[s.tipo]} › {nombreCampo(elemento)}
          </p>
        </>
      ) : (
        <>
          <h2 className="text-base font-semibold">Ajustes de la sección</h2>
          <p className="text-sm text-panel-gray">
            {config().sections.names[s.tipo]}
          </p>
        </>
      )}

      {errores.length > 0 && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-panel-error/40 bg-panel-error/5 p-3 text-sm"
        >
          <p className="font-medium text-panel-error">
            {errores.length === 1
              ? "1 campo por corregir"
              : `${errores.length} campos por corregir`}
          </p>
          <ul className="mt-1 space-y-1">
            {errores.map((x) => (
              <li key={x.ruta + x.mensaje}>
                <span className="font-medium">
                  {x.ruta === base
                    ? "La sección"
                    : nombreCampo(x.ruta.slice(base.length + 1))}
                </span>
                : {x.mensaje}
              </li>
            ))}
          </ul>
        </div>
      )}

      {elemento ? (
        <>
          <PartesElemento
            docId={sel.docId}
            indice={sel.indice}
            elemento={elemento}
          />
          <div className="mt-4 flex flex-col gap-4">
            {grupos.get(elemento)!.map((a) => (
              <Fila
                key={a.ruta}
                ajuste={a}
                docId={sel.docId}
                base={base}
                pagina={pagina}
                relativo={elemento}
              />
            ))}
          </div>
          {grupos.get(elemento)!.length === 0 &&
            !elementParts(s, elemento).length && (
              <p className="mt-4 text-sm text-panel-gray">
                Sus textos se escriben sobre la página. Para moverlo,
                duplicarlo, ocultarlo o quitarlo, usa su barra en la página.
              </p>
            )}
        </>
      ) : (
        <>
          <IdSeccion docId={sel.docId} indice={sel.indice} />
          <Diseno docId={sel.docId} indice={sel.indice} />
          {Propios && <Propios docId={sel.docId} indice={sel.indice} />}
          <Partes docId={sel.docId} indice={sel.indice} />

          {generales.length > 0 && (
            <div className="mt-4 flex flex-col gap-4">
              {generales.map((a) => (
                <Fila
                  key={a.ruta}
                  ajuste={a}
                  docId={sel.docId}
                  base={base}
                  pagina={pagina}
                />
              ))}
            </div>
          )}

          {grupos.size > 0 && (
            <nav aria-label="Elementos de la sección" className="mt-5">
              <h3 className="mb-1 text-sm font-medium">Elementos</h3>
              <ul className="flex flex-col rounded-md border border-panel-line">
                {[...grupos].map(([el, lista]) => {
                  const conError = (e.errores[sel.docId] ?? []).some((x) =>
                    x.ruta.startsWith(`${base}.${el}.`),
                  );
                  return (
                    <li
                      key={el}
                      className="border-b border-panel-line last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          window.editor!.seleccionar({
                            docId: sel.docId,
                            indice: sel.indice,
                            elemento: el,
                          })
                        }
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-panel-sheet"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {nombreElemento(s, el)}
                          </span>
                          <span className="block truncate text-xs text-panel-gray">
                            {lista
                              .map((a) =>
                                nombreCampo(
                                  a.ruta.slice(el.length + 1),
                                  a.tipo,
                                ),
                              )
                              .join(" · ")}
                          </span>
                        </span>
                        {conError && (
                          <span
                            aria-label="Tiene campos por corregir"
                            className="size-2 shrink-0 rounded-full bg-panel-error"
                          />
                        )}
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-panel-gray"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {listas.map((k) => (
                <AgregarElemento
                  key={k}
                  docId={sel.docId}
                  indice={sel.indice}
                  lista={k}
                />
              ))}
            </nav>
          )}
        </>
      )}
    </SidePanel>
  );
}
