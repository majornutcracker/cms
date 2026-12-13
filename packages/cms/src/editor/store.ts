/**
 * State of the visual editor: the documents with their changes, what is left to publish and the page
 * being edited. Every change is saved at once as a draft in the browser (drafts.ts), one per
 * document. «Publicar» publishes the current page (and, if checked, the header, the footer or the
 * shared info): each publication is a new version in the history.
 */
import { useSyncExternalStore } from "react";
import { documentStamp } from "../server/protocol.ts";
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
import type { Page, Section } from "./model.ts";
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

const DOCUMENTS = () => config().documents;
const migrate = (id: string, doc: unknown) => config().migrate(id, doc);
const GENERAL = () => config().sharedInfo.docId;

type SectionType = string;

/** This browser's preference: show the header, the footer and the floating button on the pages. */
const FRAME = () => `${config().storagePrefix}marco`;
function readFrame() {
  try {
    return localStorage.getItem(FRAME()) === "1";
  } catch {
    return false;
  }
}

const state = {
  loaded: false,
  loadFailed: false,
  docs: {} as Record<string, unknown>,
  details: {} as Record<string, DocumentDetail>,
  /** With a draft in this browser (unpublished changes) */
  pending: new Set<string>(),
  /** Of each draft: the published version it started from and when it was edited */
  drafts: {} as Record<string, { version: number | null; editedAt: string }>,
  /** The browser did not allow saving the draft */
  unsaved: false,
  errors: {} as Record<string, FieldError[]>,
  route: "/",
  publishing: false,
  notice: null as string | null,
  selection: null as EditorSelection,
  /** Field or section the canvas must scroll to (`n` changes with each request) */
  focus: null as { docId: string; path: string; n: number } | null,
  /** Steps that can be undone and redone */
  steps: { back: 0, forward: 0 },
  /** Earlier version the canvas shows in History (read only) */
  view: null as {
    docId: string;
    version: number;
    contenido: unknown;
    publicadoEn: string;
    publicadoPor: string;
  } | null,
  /** Someone else published a document that has a draft here */
  conflict: null as {
    id: string;
    por: string | null;
    en: string | null;
  } | null,
  /** The «Información compartida» dialog is open */
  sharedInfo: false,
  /**
   * The header, the footer and the floating button show on the pages (only a view setting). By default
   * they do not: only the page shows. They are edited in «Encabezado y pie de página», where they always show.
   */
  frame: false,
  /** Avisos tab: preview in the canvas (home page, not editable, with the popup) */
  preview: null as PromotionPreviewState | null,
  revision: 0,
};

const listeners = new Set<() => void>();
const notify = () => {
  state.revision++;
  listeners.forEach((f) => f());
};

export function useEditor() {
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state.revision,
  );
  return state;
}

/** Changes a list inside a document. */
function list(docId: string, path: string, f: (l: unknown[]) => unknown[]) {
  const doc = state.docs[docId];
  change(docId, setAt(doc, path, f([...(getAt(doc, path) as unknown[])])));
}

const ids = (l: Section[]) => l.map((s) => s.id);

/**
 * Model of a new section: the site's first one of that type and variant, in the pages (with their
 * changes) or, if none is left, in the repository's copy. Basic types without a variant have no
 * model: they bring their example text.
 */
function model(type: SectionType, variant?: string): Section | undefined {
  if (!variant && isBasic(type)) return;
  const wanted = variant ?? DEFAULT_VARIANT()[type];
  for (const source of [state.docs, MODELS()])
    for (const d of Object.values(source)) {
      const s = (d as Page)?.secciones?.find(
        (x) => x.tipo === type && variantOf(x) === wanted,
      );
      if (s) return s;
    }
}
/** The repository's copy of the site's pages (configuration) */
const MODELS = () => config().sections.models;

/**
 * An example section with all its parts: what it lacks (because it was removed) is taken from another
 * section of the same type, in the pages or in the repository's copy. That way, adding a part back
 * brings its usual content (the secondary button, the floating texts) and not an empty text.
 */
function fullExample(type: SectionType, variant?: string): Section {
  const base = newSection(type, type, model(type, variant)) as Record<
    string,
    unknown
  >;
  for (const source of [MODELS(), state.docs])
    for (const d of Object.values(source))
      for (const s of (d as Page)?.secciones ?? [])
        if (s.tipo === type)
          for (const [k, v] of Object.entries(s))
            if (base[k] === undefined) base[k] = structuredClone(v);
  return base as Section;
}

/** Changes the list of sections of a page. */
function sections(docId: string, f: (l: Section[]) => Section[]) {
  const doc = state.docs[docId] as Page;
  change(docId, { ...doc, secciones: f([...doc.secciones]) });
}

const bridge: Bridge = {
  documents: () =>
    state.view
      ? { ...state.docs, [state.view.docId]: state.view.contenido }
      : state.docs,
  readOnly: () => state.view !== null || state.preview !== null,
  // The promotion preview is the real site: with header and footer, on the home page
  frameVisible: () =>
    state.frame || isFrame(state.route) || state.preview !== null,
  route: () => (state.preview ? "/" : state.route),
  promotionPreview: () => state.preview,
  closePromotionPreview: () => {
    if (state.preview) state.preview = { ...state.preview, open: false };
    notify();
  },
  subscribe: (f) => {
    listeners.add(f);
    return () => listeners.delete(f);
  },
  selection: () => state.selection,
  select: (s) => {
    state.selection = s;
    notify();
  },
  move: (docId, from, to) => {
    sections(docId, (l) => {
      const [s] = l.splice(from, 1);
      l.splice(to, 0, s);
      return l;
    });
    state.selection = { docId, index: to };
  },
  toggleVisible: (docId, i) =>
    sections(docId, (l) =>
      l.map((s, j) => (j === i ? { ...s, visible: !s.visible } : s)),
    ),
  duplicate: (docId, i) => {
    sections(docId, (l) => {
      if (isRemovable(l[i].tipo))
        l.splice(i + 1, 0, duplicateSection(l[i], newId(l[i].id, ids(l))));
      return l;
    });
    state.selection = { docId, index: i + 1 };
  },
  remove: (docId, i) => {
    sections(docId, (l) =>
      isRemovable(l[i].tipo) ? l.filter((_, j) => j !== i) : l,
    );
    state.selection = null;
  },
  add: (docId, i, type, variant) => {
    sections(docId, (l) => {
      l.splice(
        i,
        0,
        newSection(type, newId(type, ids(l)), model(type, variant)),
      );
      return l;
    });
    state.selection = { docId, index: i };
  },
  example: (type, variant) => newSection(type, type, model(type, variant)),
  fullExample: (type, variant) => fullExample(type, variant),
  rename: (docId, i, nextId) => renameSection(docId, i, nextId),
  value: (docId, path) => getAt(state.docs[docId], path),
  setValue: (docId, path, value) =>
    change(docId, setAt(state.docs[docId], path, value), path),
  moveItem: (docId, path, from, to) =>
    list(docId, path, (l) => {
      const [x] = l.splice(from, 1);
      l.splice(to, 0, x);
      return l;
    }),
  duplicateItem: (docId, path, i) =>
    list(docId, path, (l) => {
      l.splice(i + 1, 0, structuredClone(l[i]));
      return l;
    }),
  removeItem: (docId, path, i) =>
    list(docId, path, (l) => l.filter((_, j) => j !== i)),
  limits: (docId, path) => limitsOf(docId, state.docs[docId], path),
  errors: (docId) => state.errors[docId] ?? [],
  focus: () => state.focus,
  variables: () => config().sharedInfo.values(state.docs[GENERAL()]),
  openSharedInfo: () => showSharedInfo(true),
  undo: () => undo(),
  redo: () => redo(),
};

/** Validates a document with its schema, as when publishing: errors show at once in the canvas. */
function validate(id: string) {
  const r = config().schemaOf(id).safeParse(state.docs[id]);
  if (r.success) delete state.errors[id];
  else
    state.errors[id] = r.error.issues.map((e) => ({
      ruta: e.path.join("."),
      mensaje: e.message,
    }));
}

/** Published version this tab knows. */
const versionOf = (id: string) => state.details[id]?.publicado?.version ?? null;
const publishedContent = (id: string) =>
  state.details[id]?.publicado?.contenido ?? state.details[id]?.base;
const nameOf = (id: string) => DOCUMENTS().find((d) => d.id === id)?.name ?? id;

/** Puts in the state what there is of the document: this browser's draft or the published one. */
function apply(d: DocumentDetail) {
  // The published content, the repository's copy and drafts with an older schema are brought to the current one
  d = { ...d, base: migrate(d.id, d.base) };
  if (d.publicado)
    d.publicado = {
      ...d.publicado,
      contenido: migrate(d.id, d.publicado.contenido),
    };
  state.details[d.id] = d;
  const read = readDraft(d.id);
  const b = read && { ...read, contenido: migrate(d.id, read.contenido) };
  state.docs = {
    ...state.docs,
    [d.id]: b?.contenido ?? d.publicado?.contenido ?? d.base,
  };
  if (b) {
    state.pending.add(d.id);
    state.drafts[d.id] = { version: b.version, editedAt: b.editadoEn };
  } else {
    state.pending.delete(d.id);
    delete state.drafts[d.id];
  }
  validate(d.id);
}

/** 409 response from the API: someone else published the document. */
const isConflict = (e: unknown): e is ApiError =>
  e instanceof ApiError && e.status === 409 && e.body.error === "conflicto";

function markConflict(id: string, c: Partial<Conflict>) {
  state.conflict = { id, por: c.por ?? null, en: c.en ?? null };
}

/** The first draft that started from a version older than the published one: ask what to do. */
function findOutdated() {
  if (state.conflict) return;
  for (const id of state.pending) {
    const b = state.drafts[id];
    if (b && b.version !== versionOf(id)) {
      const p = state.details[id]?.publicado;
      markConflict(id, {
        por: p?.publicadoPor ?? null,
        en: p?.publicadoEn ?? null,
      });
      return;
    }
  }
}

export async function load() {
  try {
    const details = await Promise.all(
      DOCUMENTS().map((d) => api.document(d.id)),
    );
    details.forEach(apply);
    state.loaded = true;
    findOutdated();
    // A forgotten draft: it exists only in this browser
    const old = [...state.pending].filter(
      (id) =>
        Date.now() - Date.parse(state.drafts[id]?.editedAt ?? "") > 86_400_000,
    );
    if (old.length)
      state.notice = `Tienes cambios sin publicar desde hace más de un día en: ${old.map(nameOf).join(", ")}. Solo están en este navegador.`;
  } catch {
    state.loadFailed = true;
  }
  notify();
}

/** Shows an earlier version in the canvas (or goes back to what is being edited, with null). */
export function viewVersion(v: typeof state.view) {
  state.view = v;
  state.selection = null;
  notify();
}

export function selectRoute(route: string) {
  state.route = route;
  state.selection = null;
  notify();
}

/* Undo and redo: each change keeps the document before and after */
type Step = {
  id: string;
  before: unknown;
  after: unknown;
  key?: string;
  time: number;
  /** Other documents that changed in the same step (when renaming a section) */
  others?: { id: string; before: unknown; after: unknown }[];
};
const back: Step[] = [];
const forward: Step[] = [];
const MAX_STEPS = 200;

/** Saves the draft in the browser; if it ended up equal to the published one, there is no draft. */
function saveLocal(id: string, doc: unknown) {
  if (JSON.stringify(doc) === JSON.stringify(publishedContent(id))) {
    deleteDraft(id);
    state.pending.delete(id);
    delete state.drafts[id];
    return;
  }
  const b = {
    contenido: doc,
    // The version it started from does not change while the draft lasts
    version: state.drafts[id]?.version ?? versionOf(id),
    editadoEn: new Date().toISOString(),
  };
  state.unsaved = !saveDraft(id, b);
  state.pending.add(id);
  state.drafts[id] = { version: b.version, editedAt: b.editadoEn };
}

function put(id: string, doc: unknown) {
  state.docs = { ...state.docs, [id]: doc };
  saveLocal(id, doc);
  validate(id);
  // The selected section may no longer exist (when undoing an «add»)
  const s = state.selection;
  if (s?.docId === id && "index" in s && !(doc as Page).secciones?.[s.index])
    state.selection = null;
  state.steps = { back: back.length, forward: forward.length };
  notify();
}

/**
 * Changes a document: it is painted and saved in the browser at once. `key` groups in a single undo
 * step what is typed in a row in the same field.
 */
export function change(id: string, doc: unknown, key?: string) {
  const last = back.at(-1);
  const now = Date.now();
  if (key && last?.id === id && last.key === key && now - last.time < 1500) {
    last.after = doc;
    last.time = now;
  } else {
    back.push({
      id,
      before: state.docs[id],
      after: doc,
      key,
      time: now,
    });
    if (back.length > MAX_STEPS) back.shift();
  }
  forward.length = 0;
  put(id, doc);
}

export function undo() {
  const p = back.pop();
  if (!p) return;
  forward.push(p);
  p.others?.forEach((o) => put(o.id, o.before));
  put(p.id, p.before);
}

export function redo() {
  const p = forward.pop();
  if (!p) return;
  back.push(p);
  p.others?.forEach((o) => put(o.id, o.after));
  put(p.id, p.after);
}

/**
 * Changes the id (the anchor) of a section and every reference to it, in a single undo step. Returns
 * the other documents that changed, to report it.
 */
export function renameSection(
  docId: string,
  i: number,
  nextId: string,
): string[] {
  const page = state.docs[docId] as Page;
  const old = page.secciones[i]?.id;
  if (!old || old === nextId) return [];
  const others = renameReferences(state.docs, docId, old, nextId);
  const base = (others[docId] as Page | undefined) ?? page;
  delete others[docId];
  const doc = {
    ...base,
    secciones: base.secciones.map((s, j) =>
      j === i ? { ...s, id: nextId } : s,
    ),
  };
  back.push({
    id: docId,
    before: page,
    after: doc,
    time: Date.now(),
    others: Object.entries(others).map(([id, d]) => ({
      id,
      before: state.docs[id],
      after: d,
    })),
  });
  if (back.length > MAX_STEPS) back.shift();
  forward.length = 0;
  for (const [id, d] of Object.entries(others)) put(id, d);
  put(docId, doc);
  return Object.keys(others);
}

/**
 * Preview of the promotion in the canvas: its elements and settings (keeps whether the popup is open
 * and on which one), or null when leaving the tab.
 */
export function setPromotionPreview(
  data: Pick<
    PromotionPreviewState,
    "elements" | "indicator" | "automatic"
  > | null,
) {
  state.preview = data
    ? {
        ...data,
        open: state.preview?.open ?? true,
        initial: state.preview?.initial ?? 0,
        openCount: state.preview?.openCount ?? 0,
        play: state.preview?.play ?? false,
      }
    : null;
  notify();
}

/**
 * Opens the preview popup on element `n`, still; with `play`, as a visitor sees it: from the
 * first one and moving on by itself.
 */
export function openPromotionPreview(n = 0, play = false) {
  if (!state.preview) return;
  state.preview = {
    ...state.preview,
    open: true,
    initial: play ? 0 : n,
    openCount: state.preview.openCount + 1,
    play,
  };
  notify();
}

/** Shows or hides the header, the footer and the floating button on the pages (only in the panel). */
export function showFrame(show: boolean) {
  state.frame = show;
  try {
    localStorage.setItem(FRAME(), show ? "1" : "0");
  } catch {
    // Without storage, the preference lasts until reloading
  }
  notify();
}

/** Opens or closes the «Información compartida» dialog (from the bar, the footer or a field). */
export function showSharedInfo(open: boolean) {
  state.sharedInfo = open;
  notify();
}

/** Goes to a field of a document: picks its page, selects the section and shows it. */
export function goTo(id: string, path: string) {
  // The shared info is edited in its dialog
  if (id === GENERAL()) {
    state.sharedInfo = true;
    notify();
    return;
  }
  const doc = DOCUMENTS().find((d) => d.id === id);
  // The pages and the header and footer (which have their own page in the panel)
  const destination = routeOf(id);
  if (doc && destination) {
    state.route = destination;
    // On pages, the section is selected (a frame's navigation may also be called `secciones`)
    const m =
      doc.kind === "pagina" || doc.kind === "legal"
        ? /^secciones\.(\d+)/.exec(path)
        : null;
    state.selection = m ? { docId: id, index: Number(m[1]) } : null;
  }
  state.focus = { docId: id, path, n: (state.focus?.n ?? 0) + 1 };
  notify();
}

/** Goes to the first field to fix in those documents: picks its page, selects the section and shows it. */
export function goToError(ids?: string[]): string | null {
  const id = (ids ?? Object.keys(state.errors)).find(
    (k) => state.errors[k]?.length,
  );
  if (!id) return null;
  goTo(id, state.errors[id][0].ruta);
  return id;
}

/** How many fields there are to fix in those documents (by default, in all of them). */
export const errorCount = (ids?: string[]) =>
  (ids ?? Object.keys(state.errors)).reduce(
    (n, id) => n + (state.errors[id]?.length ?? 0),
    0,
  );

/** Removes a document's steps from the undo history (after loading another version). */
function forgetSteps(id: string) {
  for (const l of [back, forward]) {
    const remaining = l.filter(
      (p) => p.id !== id && !p.others?.some((o) => o.id === id),
    );
    l.length = 0;
    l.push(...remaining);
  }
  state.steps = { back: back.length, forward: forward.length };
}

/** Discards a document's draft: back to the published one. */
export function discard(id: string) {
  deleteDraft(id);
  apply(state.details[id]);
  forgetSteps(id);
  notify();
}

/** Conflict: loads the published one and discards this browser's draft. */
export async function takeNewerVersion() {
  const c = state.conflict;
  if (!c) return;
  deleteDraft(c.id);
  apply(await api.document(c.id));
  forgetSteps(c.id);
  state.conflict = null;
  findOutdated();
  notify();
}

/** Conflict: the draft stays and now starts from the published version (publishing replaces it). */
export async function keepMine() {
  const c = state.conflict;
  if (!c) return;
  const d = await api.document(c.id);
  state.details[c.id] = d;
  const b = readDraft(c.id);
  if (b) {
    const updated = { ...b, version: d.publicado?.version ?? null };
    saveDraft(c.id, updated);
    state.drafts[c.id] = {
      version: updated.version,
      editedAt: updated.editadoEn,
    };
  }
  state.conflict = null;
  state.notice = `Seguirás con tu borrador de ${nameOf(c.id)}: al publicar, reemplaza la versión publicada.`;
  findOutdated();
  notify();
}

let reviewing = false;
/**
 * Checks whether someone else published a document: those without a draft here are loaded again;
 * those with one are a conflict, and the person is asked what to do with the draft.
 */
export async function checkForUpdates() {
  if (
    reviewing ||
    !state.loaded ||
    document.visibilityState !== "visible" ||
    state.publishing ||
    state.conflict
  )
    return;
  reviewing = true;
  try {
    const summaries = await api.documents();
    if (state.publishing) return;
    const loaded: string[] = [];
    for (const r of summaries) {
      if (!state.details[r.id] || r.sello === documentStamp(versionOf(r.id)))
        continue;
      if (state.pending.has(r.id)) {
        state.details[r.id] = await api.document(r.id);
        markConflict(r.id, { por: r.publicadoPor, en: r.publicadoEn });
        break;
      }
      apply(await api.document(r.id));
      forgetSteps(r.id);
      loaded.push(r.nombre);
    }
    if (loaded.length)
      state.notice = `Se cargó lo que otra persona publicó: ${loaded.join(", ")}.`;
    if (loaded.length || state.conflict) notify();
  } catch {
    // Offline: it is checked next time
  } finally {
    reviewing = false;
  }
}

/**
 * Starts the panel's state: the bridge with the canvas (`window.editor`), the frame preference and
 * the check for what other people publish. Once, when the panel opens.
 */
export function installStore() {
  window.editor = bridge;
  state.frame = readFrame();
  addEventListener("visibilitychange", () => void checkForUpdates());
  setInterval(() => void checkForUpdates(), 20_000);

  // Another tab of this browser changed a draft: it shows here at once
  addEventListener("storage", (e) => {
    const id = idFromKey(e.key);
    if (!id || !state.details[id]) return;
    apply(state.details[id]);
    forgetSteps(id);
    notify();
  });
}

/**
 * Publishes those documents (the current page and whatever is checked). If any has errors, none is
 * published.
 */
export async function publish(ids: string[]) {
  ids = ids.filter((id) => state.pending.has(id));
  if (!ids.length) return;
  if (errorCount(ids)) {
    goToError(ids);
    return;
  }
  state.publishing = true;
  notify();
  const names: string[] = [];
  let current = ids[0];
  try {
    for (const id of ids) {
      current = id;
      const version = state.drafts[id]?.version ?? versionOf(id);
      await api.publish(id, state.docs[id], documentStamp(version));
      deleteDraft(id);
      apply(await api.document(id));
      forgetSteps(id);
      names.push(nameOf(id));
    }
    state.notice = `Publicado: ${names.join(", ")}. ${
      ids.some((id) => id === config().modules.seo?.docId)
        ? "El SEO tarda 1 o 2 minutos en verse en el sitio."
        : "Los visitantes lo ven en unos segundos; buscadores y redes, cuando el sitio termine de desplegarse (1 o 2 minutos)."
    }`;
  } catch (e) {
    if (isConflict(e)) {
      state.details[current] = await api
        .document(current)
        .catch(() => state.details[current]);
      markConflict(current, e.body);
      state.notice = names.length
        ? `Publicado: ${names.join(", ")}. Lo demás no se publicó.`
        : null;
    } else if (e instanceof ApiError && e.body.errores) {
      // The server checks the same as the panel; if it still rejects something (for example, an API with
      // an older version of the schema), its errors are marked on the fields and not only in the notice
      state.errors[current] = e.body.errores;
      goToError([current]);
      state.notice = `Hay campos por corregir antes de publicar: ${e.body.errores
        .map((x) => x.mensaje)
        .join(" · ")}`;
    } else state.notice = "No se pudo publicar. Inténtalo de nuevo.";
  } finally {
    state.publishing = false;
    notify();
  }
}

export function dismissNotice() {
  state.notice = null;
  notify();
}

/** After restoring a version: loads the published one and discards that document's draft. */
export async function reload(id: string) {
  deleteDraft(id);
  apply(await api.document(id));
  forgetSteps(id);
  notify();
}
