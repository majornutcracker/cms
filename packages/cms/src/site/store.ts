/**
 * The site's content store: versioned JSON documents.
 *
 * 1. The page is painted at once with the best copy available offline: the one the build brings (with
 *    its versions) or, if newer, the one saved in this browser (localStorage).
 * 2. Then, without blocking anything, it asks for the published versions (GET <api>/versiones),
 *    downloads only the documents that changed (GET <api>/<id>/<version>, immutable cache), saves them
 *    and paints again.
 * 3. If anything fails (network, storage, an odd document), it keeps what it had. If a downloaded
 *    document breaks a page, the downloaded ones are dropped and the build copy is used again.
 */
import { useSyncExternalStore } from "react";
import type { PublishedVersions } from "../server/protocol.ts";

export interface ContentStoreOptions {
  /** The build copy: every document, by id */
  copy: Record<string, unknown>;
  /** Version of each document in the build copy */
  versions: Record<string, number>;
  /** Brings a document saved or published with an older schema to the current one */
  migrate: (id: string, doc: unknown) => unknown;
  /**
   * Minimum shape of a document (the full validation runs in the editor when publishing): a downloaded
   * or saved document that fails it is ignored.
   */
  isValid: (id: string, doc: unknown) => boolean;
  /** localStorage key of the downloaded documents */
  storageKey: string;
  /** Base path of the public read API. Default `/api/contenido` */
  api?: string;
}

/** A document saved in the browser, with its version and its stamp (see `PublishedVersions`). */
type Entry = { version: number; sello?: string; doc: unknown };

export function createContentStore(options: ContentStoreOptions) {
  const {
    copy,
    versions: copyVersions,
    migrate,
    isValid,
    storageKey,
  } = options;
  const api = options.api ?? "/api/contenido";

  function readLocal(): Record<string, Entry> {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return {};
      // What was saved with an older schema is brought to the current one
      return Object.fromEntries(
        Object.entries(JSON.parse(raw) as Record<string, Entry>).map(
          ([id, e]) => [id, { ...e, doc: migrate(id, e.doc) }],
        ),
      );
    } catch {
      return {};
    }
  }
  function saveLocal(data: Record<string, Entry>) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch {
      // No storage (private mode, quota): the next visit downloads again
    }
  }

  let local = readLocal();
  /** true after a downloaded document broke a page: only the build copy */
  let copyOnly = false;
  /**
   * Documents pinned from outside: the editor's canvas paints the pages with its drafts. Memory only;
   * the published site never uses them.
   */
  let pinned: Record<string, unknown> = {};
  let revision = 0;
  const listeners = new Set<() => void>();
  const notify = () => {
    revision++;
    listeners.forEach((f) => f());
  };

  const currentVersion = (id: string) =>
    Math.max(copyVersions[id] ?? 0, copyOnly ? 0 : (local[id]?.version ?? 0));

  /** The current document: the one saved in the browser if it is newer than the build copy. */
  function get<T>(id: string): T {
    if (pinned[id] !== undefined) return pinned[id] as T;
    const saved = local[id];
    if (
      !copyOnly &&
      saved &&
      saved.version > (copyVersions[id] ?? 0) &&
      isValid(id, saved.doc)
    )
      return saved.doc as T;
    const doc = copy[id];
    if (doc === undefined) throw new Error(`Documento desconocido: ${id}`);
    return doc as T;
  }

  /**
   * Does any document come from what this browser saved and not from the build copy? Then the page does
   * not match the prerendered HTML (painted with the copy) and cannot be hydrated.
   */
  const usesSaved = () =>
    !copyOnly &&
    Object.entries(local).some(
      ([id, l]) => l.version > (copyVersions[id] ?? 0) && isValid(id, l.doc),
    );

  /** Paints the component again when the content changes. */
  function useContent() {
    return useSyncExternalStore(
      (f) => {
        listeners.add(f);
        return () => listeners.delete(f);
      },
      () => revision,
      // Prerendering: nothing changes during the build
      () => revision,
    );
  }

  /** A downloaded document broke the page: the downloaded ones are dropped and the copy is used. */
  function discardDownloaded() {
    if (copyOnly) return false;
    copyOnly = true;
    local = {};
    saveLocal({});
    notify();
    return true;
  }

  /** Checks the published versions and downloads what changed. It never throws. */
  async function update() {
    try {
      const r = await fetch(`${api}/versiones`, {
        headers: { Accept: "application/json" },
      });
      if (!r.ok) return;
      const { versiones: versions = {}, sellos: stamps = {} } =
        (await r.json()) as PublishedVersions;
      // The server rules: what is saved and no longer published as is (a new base, another branch) goes
      const stale = Object.keys(local).filter(
        (id) =>
          !(versions[id] > local[id].version) &&
          !(
            versions[id] === local[id].version && stamps[id] === local[id].sello
          ),
      );
      if (stale.length) {
        for (const id of stale) delete local[id];
        saveLocal(local);
        notify();
      }
      const newer = Object.entries(versions).filter(
        ([id, v]) =>
          id in copy && Number.isInteger(v) && v > currentVersion(id),
      );
      if (!newer.length) return;
      const downloaded = await Promise.all(
        newer.map(async ([id, v]) => {
          try {
            // The stamp goes in the URL: the response is cached forever by version and stamp
            const d = await fetch(
              `${api}/${id}/${v}?s=${encodeURIComponent(stamps[id] ?? "")}`,
            );
            if (!d.ok) return null;
            // What was published with an older schema is brought to the current one
            const doc = migrate(id, await d.json());
            return isValid(id, doc)
              ? ([id, { version: v, sello: stamps[id], doc }] as const)
              : null;
          } catch {
            return null;
          }
        }),
      );
      const ok = downloaded.filter((b) => b !== null);
      if (!ok.length || copyOnly) return;
      local = { ...local, ...Object.fromEntries(ok) };
      saveLocal(local);
      notify();
    } catch {
      // No network or no API (dev server without the functions): it keeps what it has
    }
  }

  /** Editor's canvas: paints with these documents instead of the published ones. */
  function pinDocuments(docs: Record<string, unknown>) {
    pinned = docs;
    notify();
  }

  return {
    get,
    usesSaved,
    useContent,
    discardDownloaded,
    update,
    pinDocuments,
  };
}

export type ContentStore = ReturnType<typeof createContentStore>;
