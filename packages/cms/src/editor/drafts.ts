/**
 * Drafts in the browser (localStorage), one per document. They keep the content, the published
 * version they started from (to know whether someone else published afterwards) and the time. They
 * only exist in this browser: another computer does not see them.
 */
import { config } from "./config.ts";

/** Key of the drafts: the site's prefix and `borrador:` (stored data: it does not change). */
const PREFIJO = () => `${config().storagePrefix}borrador:`;

export type Draft = {
  contenido: unknown;
  /** Published version it started from (null: it had never been published) */
  version: number | null;
  editadoEn: string;
};

export function readDraft(id: string): Draft | null {
  try {
    const t = localStorage.getItem(PREFIJO() + id);
    return t ? (JSON.parse(t) as Draft) : null;
  } catch {
    return null;
  }
}

/** Returns false if the browser does not allow saving (strict private mode or no space). */
export function saveDraft(id: string, b: Draft) {
  try {
    localStorage.setItem(PREFIJO() + id, JSON.stringify(b));
    return true;
  } catch {
    return false;
  }
}

export function deleteDraft(id: string) {
  try {
    localStorage.removeItem(PREFIJO() + id);
  } catch {
    // No access to storage: nothing to delete
  }
}

/** The document id if the key is a draft's (for the storage event of another tab). */
export const idFromKey = (clave: string | null) =>
  clave?.startsWith(PREFIJO()) ? clave.slice(PREFIJO().length) : null;
