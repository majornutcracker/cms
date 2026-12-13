/**
 * State of the visual editor: the documents with their changes, what is left to publish and the page
 * being edited. Every change is saved at once as a draft in the browser (drafts.ts), one per
 * document. «Publicar» publishes the current page (and, if checked, the header, the footer or the
 * shared info): each publication is a new version in the history.
 */
import { useSyncExternalStore } from "react";
import { documentStamp as sello } from "../server/protocol.ts";
import {
  api,
  ApiError,
  type Conflict,
  type DocumentDetail,
  type FieldError,
} from "./api.ts";
import type {
  PromotionPreviewState,
  Bridge,
  EditorSelection,
} from "./bridge.ts";
import { config } from "./config.ts";
import { isFrame, routeOf } from "./documents.ts";
import { deleteDraft, saveDraft, idFromKey, readDraft } from "./drafts.ts";
import { limitsOf } from "./limits.ts";
import type { Page as Pagina, Section as Seccion } from "./model.ts";
import { setAt, getAt } from "./paths.ts";
import { renameReferences } from "./references.ts";
import {
  duplicateSection,
  isBasic,
  isRemovable,
  newId,
  newSection,
  DEFAULT_VARIANT,
  variantOf,
} from "./sections.ts";

const DOCUMENTOS = () => config().documents;
const migrar = (id: string, doc: unknown) => config().migrate(id, doc);
const GENERAL = () => config().sharedInfo.docId;

type TipoSeccion = string;

/** This browser's preference: show the header, the footer and the floating button on the pages. */
const MARCO = () => `${config().storagePrefix}marco`;
function leerMarco() {
  try {
    return localStorage.getItem(MARCO()) === "1";
  } catch {
    return false;
  }
}

const estado = {
  cargado: false,
  falloCarga: false,
  docs: {} as Record<string, unknown>,
  detalles: {} as Record<string, DocumentDetail>,
  /** With a draft in this browser (unpublished changes) */
  pendientes: new Set<string>(),
  /** Of each draft: the published version it started from and when it was edited */
  borradores: {} as Record<
    string,
    { version: number | null; editadoEn: string }
  >,
  /** The browser did not allow saving the draft */
  sinGuardar: false,
  errores: {} as Record<string, FieldError[]>,
  ruta: "/",
  publicando: false,
  aviso: null as string | null,
  seleccion: null as EditorSelection,
  /** Field or section the canvas must scroll to (`n` changes with each request) */
  foco: null as { docId: string; ruta: string; n: number } | null,
  /** Steps that can be undone and redone */
  pasos: { atras: 0, adelante: 0 },
  /** Earlier version the canvas shows in History (read only) */
  vista: null as {
    docId: string;
    version: number;
    contenido: unknown;
    publicadoEn: string;
    publicadoPor: string;
  } | null,
  /** Someone else published a document that has a draft here */
  conflicto: null as {
    id: string;
    por: string | null;
    en: string | null;
  } | null,
  /** The «Información compartida» dialog is open */
  infoCompartida: false,
  /**
   * The header, the footer and the floating button show on the pages (only a view setting). By default
   * they do not: only the page shows. They are edited in «Encabezado y pie de página», where they always show.
   */
  marco: false,
  /** Avisos tab: preview in the canvas (home page, not editable, with the popup) */
  previa: null as PromotionPreviewState | null,
  revision: 0,
};

const oyentes = new Set<() => void>();
const avisar = () => {
  estado.revision++;
  oyentes.forEach((f) => f());
};

export function useEditor() {
  useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => estado.revision,
  );
  return estado;
}

/** Changes a list inside a document. */
function lista(docId: string, ruta: string, f: (l: unknown[]) => unknown[]) {
  const doc = estado.docs[docId];
  change(docId, setAt(doc, ruta, f([...(getAt(doc, ruta) as unknown[])])));
}

const ids = (l: Seccion[]) => l.map((s) => s.id);

/**
 * Model of a new section: the site's first one of that type and variant, in the pages (with their
 * changes) or, if none is left, in the repository's copy. Basic types without a variant have no
 * model: they bring their example text.
 */
function modelo(tipo: TipoSeccion, variante?: string): Seccion | undefined {
  if (!variante && isBasic(tipo)) return;
  const quiere = variante ?? DEFAULT_VARIANT()[tipo];
  for (const fuente of [estado.docs, MODELOS()])
    for (const d of Object.values(fuente)) {
      const s = (d as Pagina)?.secciones?.find(
        (x) => x.tipo === tipo && variantOf(x) === quiere,
      );
      if (s) return s;
    }
}
/** The repository's copy of the site's pages (configuration) */
const MODELOS = () => config().sections.models;

/**
 * An example section with all its parts: what it lacks (because it was removed) is taken from another
 * section of the same type, in the pages or in the repository's copy. That way, adding a part back
 * brings its usual content (the secondary button, the floating texts) and not an empty text.
 */
function ejemploCompleto(tipo: TipoSeccion, variante?: string): Seccion {
  const base = newSection(tipo, tipo, modelo(tipo, variante)) as Record<
    string,
    unknown
  >;
  for (const fuente of [MODELOS(), estado.docs])
    for (const d of Object.values(fuente))
      for (const s of (d as Pagina)?.secciones ?? [])
        if (s.tipo === tipo)
          for (const [k, v] of Object.entries(s))
            if (base[k] === undefined) base[k] = structuredClone(v);
  return base as Seccion;
}

/** Changes the list of sections of a page. */
function secciones(docId: string, f: (l: Seccion[]) => Seccion[]) {
  const doc = estado.docs[docId] as Pagina;
  change(docId, { ...doc, secciones: f([...doc.secciones]) });
}

const puente: Bridge = {
  documentos: () =>
    estado.vista
      ? { ...estado.docs, [estado.vista.docId]: estado.vista.contenido }
      : estado.docs,
  soloLectura: () => estado.vista !== null || estado.previa !== null,
  // The promotion preview is the real site: with header and footer, on the home page
  marcoVisible: () =>
    estado.marco || isFrame(estado.ruta) || estado.previa !== null,
  ruta: () => (estado.previa ? "/" : estado.ruta),
  promocionPrevia: () => estado.previa,
  cerrarPromocionPrevia: () => {
    if (estado.previa) estado.previa = { ...estado.previa, abierta: false };
    avisar();
  },
  suscribir: (f) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  },
  seleccion: () => estado.seleccion,
  seleccionar: (s) => {
    estado.seleccion = s;
    avisar();
  },
  mover: (docId, de, a) => {
    secciones(docId, (l) => {
      const [s] = l.splice(de, 1);
      l.splice(a, 0, s);
      return l;
    });
    estado.seleccion = { docId, indice: a };
  },
  alternarVisible: (docId, i) =>
    secciones(docId, (l) =>
      l.map((s, j) => (j === i ? { ...s, visible: !s.visible } : s)),
    ),
  duplicar: (docId, i) => {
    secciones(docId, (l) => {
      if (isRemovable(l[i].tipo))
        l.splice(i + 1, 0, duplicateSection(l[i], newId(l[i].id, ids(l))));
      return l;
    });
    estado.seleccion = { docId, indice: i + 1 };
  },
  borrar: (docId, i) => {
    secciones(docId, (l) =>
      isRemovable(l[i].tipo) ? l.filter((_, j) => j !== i) : l,
    );
    estado.seleccion = null;
  },
  agregar: (docId, i, tipo, variante) => {
    secciones(docId, (l) => {
      l.splice(
        i,
        0,
        newSection(tipo, newId(tipo, ids(l)), modelo(tipo, variante)),
      );
      return l;
    });
    estado.seleccion = { docId, indice: i };
  },
  ejemplo: (tipo, variante) => newSection(tipo, tipo, modelo(tipo, variante)),
  ejemploCompleto: (tipo, variante) => ejemploCompleto(tipo, variante),
  renombrar: (docId, i, nuevo) => renameSection(docId, i, nuevo),
  valor: (docId, ruta) => getAt(estado.docs[docId], ruta),
  fijar: (docId, ruta, valor) =>
    change(docId, setAt(estado.docs[docId], ruta, valor), ruta),
  moverItem: (docId, ruta, de, a) =>
    lista(docId, ruta, (l) => {
      const [x] = l.splice(de, 1);
      l.splice(a, 0, x);
      return l;
    }),
  duplicarItem: (docId, ruta, i) =>
    lista(docId, ruta, (l) => {
      l.splice(i + 1, 0, structuredClone(l[i]));
      return l;
    }),
  borrarItem: (docId, ruta, i) =>
    lista(docId, ruta, (l) => l.filter((_, j) => j !== i)),
  limites: (docId, ruta) => limitsOf(docId, estado.docs[docId], ruta),
  errores: (docId) => estado.errores[docId] ?? [],
  foco: () => estado.foco,
  variables: () => config().sharedInfo.values(estado.docs[GENERAL()]),
  abrirInfoCompartida: () => showSharedInfo(true),
  deshacer: () => undo(),
  rehacer: () => redo(),
};

/** Validates a document with its schema, as when publishing: errors show at once in the canvas. */
function validar(id: string) {
  const r = config().schemaOf(id).safeParse(estado.docs[id]);
  if (r.success) delete estado.errores[id];
  else
    estado.errores[id] = r.error.issues.map((e) => ({
      ruta: e.path.join("."),
      mensaje: e.message,
    }));
}

/** Published version this tab knows. */
const versionDe = (id: string) =>
  estado.detalles[id]?.publicado?.version ?? null;
const contenidoPublicado = (id: string) =>
  estado.detalles[id]?.publicado?.contenido ?? estado.detalles[id]?.base;
const nombreDe = (id: string) =>
  DOCUMENTOS().find((d) => d.id === id)?.name ?? id;

/** Puts in the state what there is of the document: this browser's draft or the published one. */
function aplicar(d: DocumentDetail) {
  // The published content, the repository's copy and drafts with an older schema are brought to the current one
  d = { ...d, base: migrar(d.id, d.base) };
  if (d.publicado)
    d.publicado = {
      ...d.publicado,
      contenido: migrar(d.id, d.publicado.contenido),
    };
  estado.detalles[d.id] = d;
  const leido = readDraft(d.id);
  const b = leido && { ...leido, contenido: migrar(d.id, leido.contenido) };
  estado.docs = {
    ...estado.docs,
    [d.id]: b?.contenido ?? d.publicado?.contenido ?? d.base,
  };
  if (b) {
    estado.pendientes.add(d.id);
    estado.borradores[d.id] = { version: b.version, editadoEn: b.editadoEn };
  } else {
    estado.pendientes.delete(d.id);
    delete estado.borradores[d.id];
  }
  validar(d.id);
}

/** 409 response from the API: someone else published the document. */
const esConflicto = (e: unknown): e is ApiError =>
  e instanceof ApiError && e.status === 409 && e.cuerpo.error === "conflicto";

function marcarConflicto(id: string, c: Partial<Conflict>) {
  estado.conflicto = { id, por: c.por ?? null, en: c.en ?? null };
}

/** The first draft that started from a version older than the published one: ask what to do. */
function buscarDesactualizado() {
  if (estado.conflicto) return;
  for (const id of estado.pendientes) {
    const b = estado.borradores[id];
    if (b && b.version !== versionDe(id)) {
      const p = estado.detalles[id]?.publicado;
      marcarConflicto(id, {
        por: p?.publicadoPor ?? null,
        en: p?.publicadoEn ?? null,
      });
      return;
    }
  }
}

export async function load() {
  try {
    const detalles = await Promise.all(
      DOCUMENTOS().map((d) => api.documento(d.id)),
    );
    detalles.forEach(aplicar);
    estado.cargado = true;
    buscarDesactualizado();
    // A forgotten draft: it exists only in this browser
    const viejos = [...estado.pendientes].filter(
      (id) =>
        Date.now() - Date.parse(estado.borradores[id]?.editadoEn ?? "") >
        86_400_000,
    );
    if (viejos.length)
      estado.aviso = `Tienes cambios sin publicar desde hace más de un día en: ${viejos.map(nombreDe).join(", ")}. Solo están en este navegador.`;
  } catch {
    estado.falloCarga = true;
  }
  avisar();
}

/** Shows an earlier version in the canvas (or goes back to what is being edited, with null). */
export function viewVersion(v: typeof estado.vista) {
  estado.vista = v;
  estado.seleccion = null;
  avisar();
}

export function selectRoute(ruta: string) {
  estado.ruta = ruta;
  estado.seleccion = null;
  avisar();
}

/* Undo and redo: each change keeps the document before and after */
type Paso = {
  id: string;
  antes: unknown;
  despues: unknown;
  clave?: string;
  hora: number;
  /** Other documents that changed in the same step (when renaming a section) */
  otros?: { id: string; antes: unknown; despues: unknown }[];
};
const atras: Paso[] = [];
const adelante: Paso[] = [];
const MAX_PASOS = 200;

/** Saves the draft in the browser; if it ended up equal to the published one, there is no draft. */
function guardarLocal(id: string, doc: unknown) {
  if (JSON.stringify(doc) === JSON.stringify(contenidoPublicado(id))) {
    deleteDraft(id);
    estado.pendientes.delete(id);
    delete estado.borradores[id];
    return;
  }
  const b = {
    contenido: doc,
    // The version it started from does not change while the draft lasts
    version: estado.borradores[id]?.version ?? versionDe(id),
    editadoEn: new Date().toISOString(),
  };
  estado.sinGuardar = !saveDraft(id, b);
  estado.pendientes.add(id);
  estado.borradores[id] = { version: b.version, editadoEn: b.editadoEn };
}

function poner(id: string, doc: unknown) {
  estado.docs = { ...estado.docs, [id]: doc };
  guardarLocal(id, doc);
  validar(id);
  // The selected section may no longer exist (when undoing an «add»)
  const s = estado.seleccion;
  if (
    s?.docId === id &&
    "indice" in s &&
    !(doc as Pagina).secciones?.[s.indice]
  )
    estado.seleccion = null;
  estado.pasos = { atras: atras.length, adelante: adelante.length };
  avisar();
}

/**
 * Changes a document: it is painted and saved in the browser at once. `clave` groups in a single undo
 * step what is typed in a row in the same field.
 */
export function change(id: string, doc: unknown, clave?: string) {
  const ultimo = atras.at(-1);
  const ahora = Date.now();
  if (
    clave &&
    ultimo?.id === id &&
    ultimo.clave === clave &&
    ahora - ultimo.hora < 1500
  ) {
    ultimo.despues = doc;
    ultimo.hora = ahora;
  } else {
    atras.push({
      id,
      antes: estado.docs[id],
      despues: doc,
      clave,
      hora: ahora,
    });
    if (atras.length > MAX_PASOS) atras.shift();
  }
  adelante.length = 0;
  poner(id, doc);
}

export function undo() {
  const p = atras.pop();
  if (!p) return;
  adelante.push(p);
  p.otros?.forEach((o) => poner(o.id, o.antes));
  poner(p.id, p.antes);
}

export function redo() {
  const p = adelante.pop();
  if (!p) return;
  atras.push(p);
  p.otros?.forEach((o) => poner(o.id, o.despues));
  poner(p.id, p.despues);
}

/**
 * Changes the id (the anchor) of a section and every reference to it, in a single undo step. Returns
 * the other documents that changed, to report it.
 */
export function renameSection(
  docId: string,
  i: number,
  nuevo: string,
): string[] {
  const pagina = estado.docs[docId] as Pagina;
  const viejo = pagina.secciones[i]?.id;
  if (!viejo || viejo === nuevo) return [];
  const otros = renameReferences(estado.docs, docId, viejo, nuevo);
  const base = (otros[docId] as Pagina | undefined) ?? pagina;
  delete otros[docId];
  const doc = {
    ...base,
    secciones: base.secciones.map((s, j) =>
      j === i ? { ...s, id: nuevo } : s,
    ),
  };
  atras.push({
    id: docId,
    antes: pagina,
    despues: doc,
    hora: Date.now(),
    otros: Object.entries(otros).map(([id, d]) => ({
      id,
      antes: estado.docs[id],
      despues: d,
    })),
  });
  if (atras.length > MAX_PASOS) atras.shift();
  adelante.length = 0;
  for (const [id, d] of Object.entries(otros)) poner(id, d);
  poner(docId, doc);
  return Object.keys(otros);
}

/**
 * Preview of the promotion in the canvas: its elements and settings (keeps whether the popup is open
 * and on which one), or null when leaving the tab.
 */
export function setPromotionPreview(
  datos: Pick<
    PromotionPreviewState,
    "elementos" | "indicador" | "automatico"
  > | null,
) {
  estado.previa = datos
    ? {
        ...datos,
        abierta: estado.previa?.abierta ?? true,
        inicial: estado.previa?.inicial ?? 0,
        vez: estado.previa?.vez ?? 0,
        reproducir: estado.previa?.reproducir ?? false,
      }
    : null;
  avisar();
}

/**
 * Opens the preview popup on element `n`, still; with `reproducir`, as a visitor sees it: from the
 * first one and moving on by itself.
 */
export function openPromotionPreview(n = 0, reproducir = false) {
  if (!estado.previa) return;
  estado.previa = {
    ...estado.previa,
    abierta: true,
    inicial: reproducir ? 0 : n,
    vez: estado.previa.vez + 1,
    reproducir,
  };
  avisar();
}

/** Shows or hides the header, the footer and the floating button on the pages (only in the panel). */
export function showFrame(si: boolean) {
  estado.marco = si;
  try {
    localStorage.setItem(MARCO(), si ? "1" : "0");
  } catch {
    // Without storage, the preference lasts until reloading
  }
  avisar();
}

/** Opens or closes the «Información compartida» dialog (from the bar, the footer or a field). */
export function showSharedInfo(abierta: boolean) {
  estado.infoCompartida = abierta;
  avisar();
}

/** Goes to a field of a document: picks its page, selects the section and shows it. */
export function goTo(id: string, ruta: string) {
  // The shared info is edited in its dialog
  if (id === GENERAL()) {
    estado.infoCompartida = true;
    avisar();
    return;
  }
  const doc = DOCUMENTOS().find((d) => d.id === id);
  // The pages and the header and footer (which have their own page in the panel)
  const destino = routeOf(id);
  if (doc && destino) {
    estado.ruta = destino;
    // On pages, the section is selected (a frame's navigation may also be called `secciones`)
    const m =
      doc.kind === "pagina" || doc.kind === "legal"
        ? /^secciones\.(\d+)/.exec(ruta)
        : null;
    estado.seleccion = m ? { docId: id, indice: Number(m[1]) } : null;
  }
  estado.foco = { docId: id, ruta, n: (estado.foco?.n ?? 0) + 1 };
  avisar();
}

/** Goes to the first field to fix in those documents: picks its page, selects the section and shows it. */
export function goToError(ids?: string[]): string | null {
  const id = (ids ?? Object.keys(estado.errores)).find(
    (k) => estado.errores[k]?.length,
  );
  if (!id) return null;
  goTo(id, estado.errores[id][0].ruta);
  return id;
}

/** How many fields there are to fix in those documents (by default, in all of them). */
export const errorCount = (ids?: string[]) =>
  (ids ?? Object.keys(estado.errores)).reduce(
    (n, id) => n + (estado.errores[id]?.length ?? 0),
    0,
  );

/** Removes a document's steps from the undo history (after loading another version). */
function olvidarPasos(id: string) {
  for (const l of [atras, adelante]) {
    const quedan = l.filter(
      (p) => p.id !== id && !p.otros?.some((o) => o.id === id),
    );
    l.length = 0;
    l.push(...quedan);
  }
  estado.pasos = { atras: atras.length, adelante: adelante.length };
}

/** Discards a document's draft: back to the published one. */
export function discard(id: string) {
  deleteDraft(id);
  aplicar(estado.detalles[id]);
  olvidarPasos(id);
  avisar();
}

/** Conflict: loads the published one and discards this browser's draft. */
export async function takeNewerVersion() {
  const c = estado.conflicto;
  if (!c) return;
  deleteDraft(c.id);
  aplicar(await api.documento(c.id));
  olvidarPasos(c.id);
  estado.conflicto = null;
  buscarDesactualizado();
  avisar();
}

/** Conflict: the draft stays and now starts from the published version (publishing replaces it). */
export async function keepMine() {
  const c = estado.conflicto;
  if (!c) return;
  const d = await api.documento(c.id);
  estado.detalles[c.id] = d;
  const b = readDraft(c.id);
  if (b) {
    const nueva = { ...b, version: d.publicado?.version ?? null };
    saveDraft(c.id, nueva);
    estado.borradores[c.id] = {
      version: nueva.version,
      editadoEn: nueva.editadoEn,
    };
  }
  estado.conflicto = null;
  estado.aviso = `Seguirás con tu borrador de ${nombreDe(c.id)}: al publicar, reemplaza la versión publicada.`;
  buscarDesactualizado();
  avisar();
}

let revisando = false;
/**
 * Checks whether someone else published a document: those without a draft here are loaded again;
 * those with one are a conflict, and the person is asked what to do with the draft.
 */
export async function checkForUpdates() {
  if (
    revisando ||
    !estado.cargado ||
    document.visibilityState !== "visible" ||
    estado.publicando ||
    estado.conflicto
  )
    return;
  revisando = true;
  try {
    const lista = await api.documentos();
    if (estado.publicando) return;
    const cargados: string[] = [];
    for (const r of lista) {
      if (!estado.detalles[r.id] || r.sello === sello(versionDe(r.id)))
        continue;
      if (estado.pendientes.has(r.id)) {
        estado.detalles[r.id] = await api.documento(r.id);
        marcarConflicto(r.id, { por: r.publicadoPor, en: r.publicadoEn });
        break;
      }
      aplicar(await api.documento(r.id));
      olvidarPasos(r.id);
      cargados.push(r.nombre);
    }
    if (cargados.length)
      estado.aviso = `Se cargó lo que otra persona publicó: ${cargados.join(", ")}.`;
    if (cargados.length || estado.conflicto) avisar();
  } catch {
    // Offline: it is checked next time
  } finally {
    revisando = false;
  }
}

/**
 * Starts the panel's state: the bridge with the canvas (`window.editor`), the frame preference and
 * the check for what other people publish. Once, when the panel opens.
 */
export function installStore() {
  window.editor = puente;
  estado.marco = leerMarco();
  addEventListener("visibilitychange", () => void checkForUpdates());
  setInterval(() => void checkForUpdates(), 20_000);

  // Another tab of this browser changed a draft: it shows here at once
  addEventListener("storage", (e) => {
    const id = idFromKey(e.key);
    if (!id || !estado.detalles[id]) return;
    aplicar(estado.detalles[id]);
    olvidarPasos(id);
    avisar();
  });
}

/**
 * Publishes those documents (the current page and whatever is checked). If any has errors, none is
 * published.
 */
export async function publish(ids: string[]) {
  ids = ids.filter((id) => estado.pendientes.has(id));
  if (!ids.length) return;
  if (errorCount(ids)) {
    goToError(ids);
    return;
  }
  estado.publicando = true;
  avisar();
  const nombres: string[] = [];
  let actual = ids[0];
  try {
    for (const id of ids) {
      actual = id;
      const version = estado.borradores[id]?.version ?? versionDe(id);
      await api.publicar(id, estado.docs[id], sello(version));
      deleteDraft(id);
      aplicar(await api.documento(id));
      olvidarPasos(id);
      nombres.push(nombreDe(id));
    }
    estado.aviso = `Publicado: ${nombres.join(", ")}. ${
      ids.some((id) => id === config().modules.seo?.docId)
        ? "El SEO tarda 1 o 2 minutos en verse en el sitio."
        : "Los visitantes lo ven en unos segundos; buscadores y redes, cuando el sitio termine de desplegarse (1 o 2 minutos)."
    }`;
  } catch (e) {
    if (esConflicto(e)) {
      estado.detalles[actual] = await api
        .documento(actual)
        .catch(() => estado.detalles[actual]);
      marcarConflicto(actual, e.cuerpo);
      estado.aviso = nombres.length
        ? `Publicado: ${nombres.join(", ")}. Lo demás no se publicó.`
        : null;
    } else if (e instanceof ApiError && e.cuerpo.errores) {
      // The server checks the same as the panel; if it still rejects something (for example, an API with
      // an older version of the schema), its errors are marked on the fields and not only in the notice
      estado.errores[actual] = e.cuerpo.errores;
      goToError([actual]);
      estado.aviso = `Hay campos por corregir antes de publicar: ${e.cuerpo.errores
        .map((x) => x.mensaje)
        .join(" · ")}`;
    } else estado.aviso = "No se pudo publicar. Inténtalo de nuevo.";
  } finally {
    estado.publicando = false;
    avisar();
  }
}

export function dismissNotice() {
  estado.aviso = null;
  avisar();
}

/** After restoring a version: loads the published one and discards that document's draft. */
export async function reload(id: string) {
  deleteDraft(id);
  aplicar(await api.documento(id));
  olvidarPasos(id);
  avisar();
}
