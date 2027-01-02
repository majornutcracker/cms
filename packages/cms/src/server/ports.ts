/**
 * Ports: what the API needs from the platform it runs on. An adapter implements them (for example,
 * `@majornutcracker/cms-cloudflare` with D1, Access and a Pages deploy hook); the handlers only see
 * these interfaces.
 */

/** Who makes a request. */
export interface Identity {
  /** Verified email of whoever makes the request, or null if they are not allowed in. */
  whoIs(request: Request): Promise<string | null>;
}

/** Rebuilds the site after a publication (its HTML is prerendered with the published content). */
export interface Deployer {
  /** Asks for a new build. Runs in the background: the response does not wait for it. */
  deploy(): Promise<void>;
}

/** Keeps a task running after the response is sent (`waitUntil` on Workers). */
export type Background = (task: Promise<unknown>) => void;

/** Who published or saved something, and when (ISO date). */
export interface Signature {
  at: string;
  by: string;
}

/** A published version of a document; `content` is its JSON text. */
export interface StoredVersion extends Signature {
  version: number;
  content: string;
}

export interface NewVersion extends Signature {
  id: string;
  schemaVersion: number;
  content: string;
  /** Versions to keep for this document; older ones are deleted in the same write */
  keep: number;
}

/** Documents: what is published (one version per document) and their history. */
export interface DocumentStore {
  /** The published version of every document that has one. */
  listPublished(): Promise<(Signature & { id: string; version: number })[]>;
  /** The published version of a document, with its content. */
  getPublished(id: string): Promise<StoredVersion | null>;
  /** Published version of a document and who published it, without the content. */
  getStamp(id: string): Promise<(Signature & { version: number }) | null>;
  /** Published versions of a document, newest first. */
  listHistory(id: string): Promise<(Signature & { version: number })[]>;
  /** One version from the history. */
  getVersion(id: string, version: number): Promise<StoredVersion | null>;
  /** Publishes a new version (history and published, in one write). Returns its number. */
  publish(version: NewVersion): Promise<number>;

  /** For the site: published version of each document. Empty if nothing was ever published. */
  publishedVersions(): Promise<
    { id: string; version: number; schemaVersion: number; at: string }[]
  >;
  /**
   * For the site: the content of a version if it is the published one, or it was until `since`
   * (ISO date). Other versions are not public.
   */
  publicVersion(
    id: string,
    version: number,
    since: string,
  ): Promise<string | null>;
}

/** A promotion as stored: its JSON text and who saved it. */
export interface PromotionRow extends Signature {
  content: string;
}

export interface NewImage {
  id: string;
  type: string;
  /** base64 */
  data: string;
  bytes: number;
  createdAt: string;
}

/**
 * One change to the promotion, written at once: new images, what is published (`null` removes it,
 * absent leaves it), the draft, the images to keep (the rest are deleted; none kept deletes them all)
 * and the log entry.
 */
export interface PromotionChange {
  addImages: NewImage[];
  published?: (PromotionRow & { stamp: string }) | null;
  draft?: PromotionRow;
  keepImages: string[];
  log: Signature & { action: string; keep: number };
}

/** The promotion: what is published and the draft (Edición), without history. */
export interface PromotionStore {
  /** What is published and the draft. */
  read(): Promise<{
    published: PromotionRow | null;
    draft: PromotionRow | null;
  }>;
  /**
   * Stores from before the draft kept what was saved but not published in the published row: it moves
   * to the draft.
   */
  moveLegacyToDraft(): Promise<void>;
  write(change: PromotionChange): Promise<void>;
  /** For the site: what is published, with its stamp. Null if there is nothing (or no store yet). */
  readPublished(): Promise<{ content: string; stamp: string } | null>;
}

/**
 * An image's data: base64 text, or its bytes. A store that keeps bytes (object storage) returns them as
 * they are, so that serving an image does not decode it.
 */
export type StoredImageData = string | Uint8Array<ArrayBuffer> | ReadableStream;

/** Images of the promotion. Writing them goes with `PromotionChange`, in the same write. */
export interface ImageStore {
  /** Which of these ids exist. */
  existing(ids: string[]): Promise<string[]>;
  /** These images, with their data (base64). */
  getMany(ids: string[]): Promise<{ id: string; type: string; data: string }[]>;
  /** One image, for the site. */
  get(id: string): Promise<{ type: string; data: StoredImageData } | null>;
}

/**
 * An entry of a collection. It always has a draft, something published, or both. `content` is its JSON
 * text.
 */
export interface EntryRow {
  id: string;
  /** Last published version, even if it was withdrawn later. 0: never published */
  version: number;
  /** Changes with every write: a change only applies to the revision it started from */
  revision: number;
  createdAt: string;
  /** Its address on the site. Null while it is not published */
  address: string | null;
  draft: (Signature & { content: string }) | null;
  published: (Signature & { content: string }) | null;
}

/** An entry in the editor's list, with the title and the date of its draft or, without one, of what is published. */
export interface EntrySummary extends EntryRow {
  title: string | null;
  date: string | null;
}

/** An entry as the site reads it. */
export interface PublishedEntry {
  id: string;
  version: number;
  at: string;
  content: string;
}

/** Which entry to change, and the revision the change starts from. */
export type EntryRevision = Pick<EntryRow, "id" | "revision">;

/**
 * Entries of the collections: drafts, what is published and its history. Every change is conditional on
 * `EntryRevision`, in the same write: it returns the entry as it is left, or null if it was no longer in
 * that revision (and then nothing changes).
 */
export interface EntryStore {
  /** Every entry of a collection, the last one changed first. Their `content` can come empty. */
  list(collection: string): Promise<EntrySummary[]>;
  get(collection: string, id: string): Promise<EntryRow | null>;
  create(
    entry: Signature & { id: string; collection: string; draft: string },
  ): Promise<EntryRow>;
  saveDraft(
    entry: EntryRevision,
    draft: Signature & { content: string },
  ): Promise<EntryRow | null>;
  /**
   * Publishes a new version and drops the draft. `"address"`: another published entry of the collection has
   * that address, and nothing changes. An entry keeps the addresses it had, until another one takes them.
   */
  publish(
    entry: EntryRevision,
    version: Signature & {
      schemaVersion: number;
      address: string;
      date: string;
      content: string;
      /** Versions to keep in the history of this entry */
      keep: number;
    },
  ): Promise<EntryRow | "address" | null>;
  /** Takes it off the site. What was published becomes the draft, unless it already had one. */
  withdraw(entry: EntryRevision, by: Signature): Promise<EntryRow | null>;
  /** Drops the draft of a published entry. */
  discardDraft(entry: EntryRevision): Promise<EntryRow | null>;
  /** Deletes an entry that is not published, with its history and its addresses. */
  remove(entry: EntryRevision): Promise<boolean>;
  /** Published versions of an entry, newest first. */
  listHistory(id: string): Promise<(Signature & { version: number })[]>;
  getVersion(id: string, version: number): Promise<StoredVersion | null>;

  /**
   * For the site: a page of the published entries, by date (newest first), with an empty `cuerpo`. Empty
   * if nothing was ever published.
   */
  published(
    collection: string,
    page: { limit: number; offset: number },
  ): Promise<{ total: number; entries: PublishedEntry[] }>;
  /** For the site: the published entry that has this address, or had it and nobody else took it. */
  publishedAt(
    collection: string,
    address: string,
  ): Promise<PublishedEntry | null>;
}

/** Everything the API stores. */
export interface Store {
  documents: DocumentStore;
  promotion: PromotionStore;
  images: ImageStore;
  entries: EntryStore;
}
