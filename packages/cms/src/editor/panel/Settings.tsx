/**
 * Settings of the selected section: its identifier (the anchor), which optional parts show, what is
 * not visible text (where a button leads, which WhatsApp message it sends, the icon of an element of a
 * basic type, the description of a photo) and the fields to fix.
 */
import { useId, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  CUSTOM_MESSAGE,
  isCustomMessage,
} from "../../schema/custom-message.ts";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import type { Page, Section } from "../model.ts";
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
  optionalParts,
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

type Type =
  | "destino"
  | "mensaje"
  | "icono"
  | "alineacion"
  | "alt"
  | "opcion"
  | "foto"
  | "ancho";
type Setting = { path: string; type: Type };

/** Keys that never show: identifiers and design of the templates. */
const NEVER = () => new Set(config().sections.hiddenKeys);

/** Walks the section and gathers its settings, with the path relative to the section. */
function collect(v: unknown, path: string, basic: boolean, out: Setting[]) {
  if (Array.isArray(v)) {
    v.forEach((x, i) =>
      collect(x, path ? `${path}.${i}` : String(i), basic, out),
    );
    return out;
  }
  if (!v || typeof v !== "object") return out;
  for (const [k, x] of Object.entries(v)) {
    if (NEVER().has(k)) continue;
    const r = path ? `${path}.${k}` : k;
    if (k === "foto") {
      // The photo is chosen from the catalog; its description, separately
      out.push({ path: typeof x === "string" ? r : `${r}.id`, type: "foto" });
      if (typeof x === "object") collect(x, r, basic, out);
    } else if ((k === "destino" || k === "ruta") && typeof x === "string")
      out.push({ path: r, type: "destino" });
    else if (k === "mensaje" && typeof x === "string")
      out.push({ path: r, type: "mensaje" });
    else if (k === "icono" && typeof x === "string") {
      if (basic) out.push({ path: r, type: "icono" });
    } else if (k === "alt") out.push({ path: r, type: "alt" });
    else if (typeof x === "boolean") out.push({ path: r, type: "opcion" });
    else collect(x, r, basic, out);
  }
  return out;
}

/** Settings that are not in the content while they have their default value: the alignment. */
function withExtras(type: string, settings: Setting[]): Setting[] {
  return config().sections.withAlignment.includes(type)
    ? [{ path: "alineacion", type: "alineacion" }, ...settings]
    : settings;
}

/** Name of each element of a list, in singular. */
const ONE = () => config().labels.items;
/** Name of a setting by its last key */
const END = () => config().labels.settings;

/** «items.2.icono» → «Elemento 3 · Ícono»; «boton.destino» → «Botón · Lleva a». */
function fieldName(path: string, type?: Type) {
  const p = path.split(".");
  const parts: string[] = [];
  p.forEach((k, i) => {
    if (/^\d+$/.test(k)) return;
    const n = p[i + 1];
    if (n !== undefined && /^\d+$/.test(n))
      parts.push(`${ONE()[k] ?? fieldLabel(k)} ${Number(n) + 1}`);
    else if (i === p.length - 1)
      parts.push(
        type === "opcion" && config().labels.options[k]
          ? config().labels.options[k]
          : (END()[k] ?? fieldLabel(k)),
      );
    else parts.push(config().labels.parents[k] ?? fieldLabel(k));
  });
  return parts.join(" · ");
}

const entry =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";

function Row({
  setting,
  docId,
  base,
  page,
  relative,
}: {
  setting: Setting;
  docId: string;
  base: string;
  page: Page;
  /** In the view of an element (`items.2`), the labels go without its name */
  relative?: string;
}) {
  const e = useEditor();
  /** Name of the field; inside an element, without the element's name */
  const nc = (r: string, t?: Type) =>
    relative && r.startsWith(`${relative}.`)
      ? fieldName(r.slice(relative.length + 1), t)
      : relative === r
        ? ""
        : fieldName(r, t);
  const id = useId();
  const path = `${base}.${setting.path}`;
  const value = getAt(e.docs[docId], path);
  const change = (v: unknown) =>
    window.editor!.setValue(docId, path, v as string);
  const error = e.errors[docId]
    ?.filter((x) => x.ruta === path)
    .map((x) => x.mensaje)
    .join(" · ");
  const title = nc(setting.path, setting.type);

  if (setting.type === "destino")
    return (
      <div>
        <ActionControl
          label={title}
          value={String(value)}
          change={change}
          currentPage={page}
          // Service cards lead to a page; buttons can do any of the four things
          types={
            setting.path.endsWith(".ruta")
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

  if (setting.type === "foto") {
    const type = (getAt(e.docs[docId], base) as { tipo: string }).tipo;
    return (
      <PhotoPicker
        label={nc(setting.path.replace(/\.id$/, "")) || "Foto"}
        value={String(value)}
        type={type}
        change={change}
      />
    );
  }

  if (setting.type === "ancho") {
    // How many grid columns the card spans: never more than the grid
    const columns = (getAt(e.docs[docId], base) as { columnas: number })
      .columnas;
    const n = Math.min(Number(value ?? 1), columns);
    return (
      <Segments
        label={
          relative
            ? "Columnas que ocupa"
            : `${nc(setting.path.replace(/\.ancho$/, ""))}: columnas que ocupa`
        }
        value={String(n)}
        change={(v) => change(v === "1" ? undefined : Number(v))}
        options={Array.from({ length: columns }, (_, i) => ({
          value: String(i + 1),
          name: String(i + 1),
          preview: null,
        }))}
      />
    );
  }

  if (setting.type === "icono")
    return <IconPicker label={title} value={String(value)} change={change} />;

  if (setting.type === "alineacion")
    return (
      <Segments
        label={title}
        value={(value as string) ?? "izquierda"}
        // On the left is the usual: the field is removed
        change={(v) => change(v === "izquierda" ? undefined : v)}
        options={[
          {
            value: "izquierda",
            name: "Izquierda",
            preview: <AlignLeft aria-hidden className="size-4" />,
          },
          {
            value: "centro",
            name: "Centro",
            preview: <AlignCenter aria-hidden className="size-4" />,
          },
        ]}
      />
    );

  if (setting.type === "opcion")
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(ev) => change(ev.target.checked)}
        />
        {title}
      </label>
    );

  const messages = (
    e.docs[config().sharedInfo.docId] as { mensajes?: Record<string, string> }
  )?.mensajes;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {title}
      </label>
      {setting.type === "mensaje" && (
        <>
          <select
            id={id}
            value={isCustomMessage(String(value)) ? "propio" : String(value)}
            onChange={(ev) =>
              change(
                ev.target.value === "propio"
                  ? // Starts with the text of the message it had, so it is not typed from scratch
                    `${CUSTOM_MESSAGE}${messages?.[String(value)] ?? messages?.[config().whatsappMessages.keys[0]] ?? ""}`
                  : ev.target.value,
              )
            }
            className={entry}
          >
            {config().whatsappMessages.keys.map((m) => (
              <option key={m} value={m}>
                {config().whatsappMessages.names[m]}
              </option>
            ))}
            <option value="propio">Mensaje propio (solo este botón)</option>
          </select>
          {isCustomMessage(String(value)) ? (
            <div className="mt-2">
              <CustomMessage
                value={String(value).slice(CUSTOM_MESSAGE.length)}
                change={(text) => change(`${CUSTOM_MESSAGE}${text}`)}
              />
            </div>
          ) : (
            messages?.[String(value)] && (
              <p className="mt-1 text-xs text-panel-gray">
                «{messages[String(value)]}»
              </p>
            )
          )}
        </>
      )}
      {setting.type === "alt" && (
        <textarea
          id={id}
          rows={2}
          value={String(value ?? "")}
          onChange={(ev) => change(ev.target.value)}
          className={entry}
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
function SectionId({ docId, index }: { docId: string; index: number }) {
  const e = useEditor();
  const id = useId();
  const page = e.docs[docId] as Page;
  const current = page.secciones[index].id;
  const [value, setValue] = useState(current);
  const [notice, setNotice] = useState<string | null>(null);
  // Another section, or its id changed elsewhere: start again (adjusted during the render)
  const section = `${docId}|${index}|${current}`;
  const [shown, setShown] = useState(section);
  if (shown !== section) {
    setShown(section);
    setValue(current);
    setNotice(null);
  }
  const others = page.secciones.filter((_, j) => j !== index).map((s) => s.id);
  const problem = value === current ? null : idProblem(value, others);
  const save = () => {
    if (value === current || problem) return;
    const changed = window.editor!.rename(docId, index, value);
    setNotice(
      changed.length
        ? `También se actualizaron los enlaces de: ${changed.map(documentName).join(", ")}.`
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
          value={value}
          spellCheck={false}
          aria-invalid={problem ? true : undefined}
          aria-describedby={`${id}-ayuda`}
          onChange={(ev) => setValue(ev.target.value.trim().toLowerCase())}
          onBlur={save}
          onKeyDown={(ev) => {
            if (ev.key === "Enter") save();
            if (ev.key === "Escape") setValue(current);
          }}
          className="no-ring min-w-0 flex-1 bg-transparent py-1.5 pl-0.5 text-sm"
        />
      </div>
      {problem ? (
        <p role="alert" className="text-xs text-panel-error">
          {problem}
        </p>
      ) : (
        <p id={`${id}-ayuda`} className="text-xs text-panel-gray">
          Los botones bajan a la sección con este nombre. Si lo cambias, se
          actualizan los que ya llevan aquí.
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs text-panel-gray">
          {notice}
        </p>
      )}
    </div>
  );
}

/**
 * Optional parts («Mostrar»): unchecking hides the part on the site and keeps its text; «Quitar»
 * deletes it. A part the section does not have is added with an example text.
 */
function Parts({ docId, index }: { docId: string; index: number }) {
  const e = useEditor();
  const s = (e.docs[docId] as Page).secciones[index];
  const base = `secciones.${index}`;
  const p0 = window.editor!;
  const parts = optionalParts(
    s.tipo,
    variantOf(s),
    p0.fullExample(s.tipo, variantOf(s)),
  );
  if (!parts.length) return null;
  const p = window.editor!;
  const setHidden = (l: string[]) =>
    p.setValue(docId, `${base}.ocultos`, l.length ? l : undefined);
  const hidden = s.ocultos ?? [];
  return (
    <fieldset className="mt-4 flex min-w-0 flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">Mostrar</legend>
      {parts.map((o) => {
        const present = getAt(s, o.field) !== undefined;
        const isHiddenPart = isHidden(s, o.field);
        return (
          <div key={o.field} className="flex items-center gap-2 text-sm">
            <label className="flex flex-1 items-center gap-2 py-0.5">
              <input
                type="checkbox"
                checked={present && !isHiddenPart}
                onChange={(ev) => {
                  if (!ev.target.checked) setHidden([...hidden, o.field]);
                  else {
                    if (!present)
                      p.setValue(
                        docId,
                        `${base}.${o.field}`,
                        structuredClone(o.value),
                      );
                    if (isHiddenPart)
                      setHidden(hidden.filter((c) => c !== o.field));
                  }
                }}
              />
              {o.name}
              {isHiddenPart && (
                <span className="text-xs text-panel-gray">
                  · oculto, sin borrar
                </span>
              )}
            </label>
            {present && !o.fixed && (
              <button
                type="button"
                aria-label={`Quitar ${o.name.toLowerCase()}`}
                title="Borra esta parte y su texto"
                onClick={() => {
                  p.setValue(docId, `${base}.${o.field}`, undefined);
                  if (isHiddenPart)
                    setHidden(hidden.filter((c) => c !== o.field));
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
function Design({ docId, index }: { docId: string; index: number }) {
  const e = useEditor();
  const s = (e.docs[docId] as Page).secciones[index];
  const variants = VARIANTS()[s.tipo];
  const p = window.editor!;
  const base = `secciones.${index}`;
  const variant = variantOf(s);
  // How many columns on a computer (types that do not choose go in a row, as many as elements)
  const c = config().sections.columns[s.tipo];
  const columns = c
    ? {
        value: s.columnas ?? c.default,
        options: c.options,
        defaultValue: c.default,
      }
    : null;
  // Order of the columns on a computer (on a phone, the content goes first)
  const side = config().sections.photoSide[s.tipo];
  const order = side ? ((s.orden as string | undefined) ?? side) : null;
  if (!variants && !columns && !order) return null;
  return (
    <div className="mt-4 flex flex-col gap-4">
      {variants && (
        <div>
          <label
            htmlFor={`${base}-variante`}
            className="mb-1 block text-sm font-medium"
          >
            Estilo
          </label>
          <select
            id={`${base}-variante`}
            value={variant}
            onChange={(ev) =>
              p.setValue(
                docId,
                base,
                withVariant(
                  s,
                  ev.target.value,
                  p.example(s.tipo, ev.target.value),
                ),
              )
            }
            className={entry}
          >
            {variants.map((v) => (
              <option key={v.value} value={v.value}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {columns && (
        <Segments
          label="Columnas en computadora"
          value={String(columns.value)}
          change={(v) =>
            p.setValue(
              docId,
              `${base}.columnas`,
              // The usual columns are not saved
              Number(v) === columns.defaultValue ? undefined : Number(v),
            )
          }
          options={columns.options.map((n) => ({
            value: String(n),
            name: String(n),
            preview: null,
          }))}
        />
      )}
      {order && (
        <Segments
          label="En computadora, a la izquierda"
          value={order}
          change={(v) =>
            p.setValue(
              docId,
              `${base}.orden`,
              // Each section's usual order is not saved
              v === side ? undefined : v,
            )
          }
          options={[
            { value: "contenido", name: "El texto", preview: null },
            { value: "foto", name: "La foto", preview: null },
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
function ElementParts({
  docId,
  index,
  element,
}: {
  docId: string;
  index: number;
  element: string;
}) {
  const e = useEditor();
  const s = (e.docs[docId] as Page).secciones[index];
  const parts = elementParts(s, element);
  if (!parts.length) return null;
  const base = `secciones.${index}`;
  return (
    <div className="mt-4 flex min-w-0 flex-col">
      <h3 className="mb-1 text-sm font-medium">Textos opcionales</h3>
      <ul className="flex flex-col">
        {parts.map((o) => {
          const present = getAt(s, o.field) !== undefined;
          const action = `${present ? "Quitar" : "Agregar"} ${o.name.toLowerCase()}`;
          // Of an element inside the element (a check): named by its text
          const parent = o.field.slice(0, o.field.lastIndexOf("."));
          const owner =
            parent !== element
              ? textOf(getAt(s, parent)) ||
                fieldName(parent.slice(element.length + 1))
              : null;
          return (
            <li
              key={o.field}
              className="flex items-center gap-2 border-b border-panel-line py-1.5 text-sm last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate">{owner ?? o.name}</span>
              <button
                type="button"
                aria-label={owner ? `${action}: ${owner}` : action}
                onClick={() =>
                  window.editor!.setValue(
                    docId,
                    `${base}.${o.field}`,
                    present ? undefined : structuredClone(o.value),
                  )
                }
                className={cn(
                  "shrink-0 rounded px-1.5 py-0.5 text-xs",
                  present
                    ? "text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
                    : "font-medium text-panel-ink ring-1 ring-panel-line hover:bg-panel-sheet",
                )}
              >
                {present ? action : `＋ ${action}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Lists of elements with fields of a section (`items`, `preguntas`, `columnas`…). */
const listsOf = (s: Section) =>
  Object.entries(s)
    .filter(
      ([k, v]) =>
        !NEVER().has(k) &&
        Array.isArray(v) &&
        v.length > 0 &&
        v.every((x) => x && typeof x === "object" && !Array.isArray(x)),
    )
    .map(([k]) => k);

/**
 * «＋ Agregar pregunta»: copies the last element of the list (to type on top), chooses it and scrolls
 * the page to it. It does not show in lists of a fixed size or when the maximum is reached.
 */
function AddElement({
  docId,
  index,
  list,
}: {
  docId: string;
  index: number;
  list: string;
}) {
  const e = useEditor();
  const s = (e.docs[docId] as Page).secciones[index];
  const path = `secciones.${index}.${list}`;
  const total = ((s as unknown as Record<string, unknown[]>)[list] ?? [])
    .length;
  const p = window.editor!;
  const { fixed, max } = p.limits(docId, path);
  if (fixed || !total) return null;
  const name = (ONE()[list] ?? "elemento").toLowerCase();
  const full = total >= max;
  return (
    <button
      type="button"
      disabled={full}
      onClick={() => {
        p.duplicateItem(docId, path, total - 1);
        // The first text of the new element, to scroll the page to it
        const added = p.value(docId, `${path}.${total}`) as Record<
          string,
          unknown
        >;
        const text = Object.keys(added ?? {}).find(
          (k) =>
            typeof added[k] === "string" && !NEVER().has(k) && k !== "icono",
        );
        goTo(docId, text ? `${path}.${total}.${text}` : path);
        p.select({ docId, index, element: `${list}.${total}` });
      }}
      className="mt-2 w-full rounded-md border border-dashed border-panel-line px-3 py-1.5 text-sm font-medium hover:bg-panel-sheet disabled:cursor-default disabled:opacity-50"
    >
      ＋ Agregar {name}
      {full && (
        <span className="font-normal text-panel-gray"> · máximo {max}</span>
      )}
    </button>
  );
}

/** The text that names an element (its title, name, text or question), without the highlight. */
function textOf(v: unknown) {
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
function elementName(s: Section, element: string) {
  const v = getAt(s, element) as Record<string, unknown> | string | undefined;
  const text =
    v && typeof v === "object"
      ? (v.titulo ?? v.nombre ?? v.texto ?? v.pregunta)
      : undefined;
  const name = fieldName(element);
  return typeof text === "string" && text
    ? `${name} · ${text.replace(/\*\*/g, "")}`
    : name;
}

export function Settings() {
  const e = useEditor();
  const sel = e.selection;
  if (!sel) return null;
  const { Region, Widget, sections: own } = config().settings;
  if ("region" in sel) return <Region docId={sel.docId} region={sel.region} />;
  if ("widget" in sel)
    return <Widget docId={sel.docId} widget={sel.widget} type={sel.type} />;
  const page = e.docs[sel.docId] as Page;
  const s = page?.secciones?.[sel.index];
  if (!s) return null;
  const base = `secciones.${sel.index}`;
  // The type's own settings (the prices of a package, the date of a legal page)
  const Own = own[s.tipo];
  // Icons are chosen in basic types and in the cover
  const withIcons = true;
  // Without the fields that do not go with its variant (the photo of the final Call to action as a card).
  // Of Packages, only the prices (separately).
  const ownOnly = config().sections.ownSettingsOnly.includes(s.tipo);
  const settings = ownOnly
    ? []
    : withExtras(s.tipo, collect(s, "", withIcons, [])).filter(
        (a) => !notApplicable(s).includes(a.path.split(".")[0]),
      );
  // Cards that can span more than one column (Benefits)
  if (config().sections.itemWidth.includes(s.tipo))
    (s.items as unknown[]).forEach((_, i) =>
      settings.push({ path: `items.${i}.ancho`, type: "ancho" }),
    );
  // Two levels: the section (the general settings and the list of its elements) and an element, only its own
  const groups = new Map<string, Setting[]>();
  const general: Setting[] = [];
  // Every element of the section's lists is in «Elementos», even without settings (a question): that
  // way all of them show and are added from here
  const lists = ownOnly ? [] : listsOf(s);
  for (const k of lists)
    (s as unknown as Record<string, unknown[]>)[k].forEach((_, i) =>
      groups.set(`${k}.${i}`, []),
    );
  for (const a of settings) {
    const el = elementOf(a.path);
    if (!el) general.push(a);
    else groups.set(el, [...(groups.get(el) ?? []), a]);
  }
  // An element inside another (a check of a card) opens the outer one: its settings are there
  const element =
    [...groups.keys()].find(
      (g) => sel.element === g || sel.element?.startsWith(`${g}.`),
    ) ?? null;
  const prefix = element ? `${base}.${element}` : base;
  const errors = (e.errors[sel.docId] ?? []).filter(
    (x) => x.ruta === prefix || x.ruta.startsWith(`${prefix}.`),
  );
  const back = () =>
    window.editor!.select({ docId: sel.docId, index: sel.index });

  return (
    <SidePanel
      label={element ? "Ajustes del elemento" : "Ajustes de la sección"}
    >
      {element ? (
        <>
          <button
            type="button"
            onClick={back}
            className="-ml-1 flex items-center gap-1 rounded px-1 text-sm text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
          >
            <ChevronLeft aria-hidden className="size-4" /> Volver a la sección
          </button>
          <h2 className="mt-2 text-base font-semibold">
            {elementName(s, element)}
          </h2>
          <p className="text-sm text-panel-gray">
            {config().sections.names[s.tipo]} › {fieldName(element)}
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

      {errors.length > 0 && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-panel-error/40 bg-panel-error/5 p-3 text-sm"
        >
          <p className="font-medium text-panel-error">
            {errors.length === 1
              ? "1 campo por corregir"
              : `${errors.length} campos por corregir`}
          </p>
          <ul className="mt-1 space-y-1">
            {errors.map((x) => (
              <li key={x.ruta + x.mensaje}>
                <span className="font-medium">
                  {x.ruta === base
                    ? "La sección"
                    : fieldName(x.ruta.slice(base.length + 1))}
                </span>
                : {x.mensaje}
              </li>
            ))}
          </ul>
        </div>
      )}

      {element ? (
        <>
          <ElementParts docId={sel.docId} index={sel.index} element={element} />
          <div className="mt-4 flex flex-col gap-4">
            {groups.get(element)!.map((a) => (
              <Row
                key={a.path}
                setting={a}
                docId={sel.docId}
                base={base}
                page={page}
                relative={element}
              />
            ))}
          </div>
          {groups.get(element)!.length === 0 &&
            !elementParts(s, element).length && (
              <p className="mt-4 text-sm text-panel-gray">
                Sus textos se escriben sobre la página. Para moverlo,
                duplicarlo, ocultarlo o quitarlo, usa su barra en la página.
              </p>
            )}
        </>
      ) : (
        <>
          <SectionId docId={sel.docId} index={sel.index} />
          <Design docId={sel.docId} index={sel.index} />
          {Own && <Own docId={sel.docId} index={sel.index} />}
          <Parts docId={sel.docId} index={sel.index} />

          {general.length > 0 && (
            <div className="mt-4 flex flex-col gap-4">
              {general.map((a) => (
                <Row
                  key={a.path}
                  setting={a}
                  docId={sel.docId}
                  base={base}
                  page={page}
                />
              ))}
            </div>
          )}

          {groups.size > 0 && (
            <nav aria-label="Elementos de la sección" className="mt-5">
              <h3 className="mb-1 text-sm font-medium">Elementos</h3>
              <ul className="flex flex-col rounded-md border border-panel-line">
                {[...groups].map(([el, list]) => {
                  const withError = (e.errors[sel.docId] ?? []).some((x) =>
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
                          window.editor!.select({
                            docId: sel.docId,
                            index: sel.index,
                            element: el,
                          })
                        }
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-panel-sheet"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {elementName(s, el)}
                          </span>
                          <span className="block truncate text-xs text-panel-gray">
                            {list
                              .map((a) =>
                                fieldName(a.path.slice(el.length + 1), a.type),
                              )
                              .join(" · ")}
                          </span>
                        </span>
                        {withError && (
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
              {lists.map((k) => (
                <AddElement
                  key={k}
                  docId={sel.docId}
                  index={sel.index}
                  list={k}
                />
              ))}
            </nav>
          )}
        </>
      )}
    </SidePanel>
  );
}
