import type { PromotionSubmission } from "../schema/promotion-schema.ts";
import type {
  ImageType,
  Promotion,
  PromotionAction,
} from "../schema/promotion.ts";
import { config } from "./config.ts";
import type { DocumentKind } from "./config.ts";

export type FieldError = { ruta: string; mensaje: string };

export type DocumentSummary = {
  id: string;
  nombre: string;
  clase: DocumentKind;
  version: number | null;
  publicadoEn: string | null;
  publicadoPor: string | null;
  /** Published version (documentStamp from @majornutcracker/cms/server) */
  sello: string;
};

/** 409 response: someone else published the document. */
export type Conflict = {
  sello: string;
  por: string | null;
  en: string | null;
};

export type DocumentDetail = {
  id: string;
  base: unknown;
  publicado: {
    version: number;
    contenido: unknown;
    publicadoEn: string;
    publicadoPor: string;
  } | null;
};

export type HistoryVersion = {
  version: number;
  publicadoEn: string;
  publicadoPor: string;
};

/** An API error with its body (for example, the validation errors). */
export class ApiError extends globalThis.Error {
  status: number;
  body: { error?: string; errores?: FieldError[] } & Partial<Conflict>;
  constructor(
    status: number,
    body: { error?: string; errores?: FieldError[] } & Partial<Conflict>,
  ) {
    super(`API ${status}: ${body.error ?? ""}`);
    this.status = status;
    this.body = body;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, body);
  return body as T;
}

/** `stamp`: the state of the document this tab knows; if it changed on the server, it answers 409. */
const send = (method: string, body?: unknown, stamp?: string): RequestInit => ({
  method,
  // Let the save finish even if the tab is closed (documents weigh less than 64 KB)
  keepalive: true,
  headers: {
    "Content-Type": "application/json",
    ...(stamp !== undefined ? { "X-Sello": stamp } : {}),
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Promotion of one side (Edición or published), when it was saved or published and by whom. */
export type PromotionSide = { promocion: Promotion; en: string; por: string };
/** The published promotion and the one in Edición (Avisos tab), with the data of its images. */
export type PromotionState = {
  publicada: PromotionSide | null;
  edicion: PromotionSide | null;
  imagenes: Record<string, { tipo: ImageType; datos: string }>;
};

export const api = {
  me: () => request<{ correo: string }>("/api/yo"),
  documents: () => request<DocumentSummary[]>("/api/documentos"),
  document: (id: string) => request<DocumentDetail>(`/api/documentos/${id}`),
  /** Publishes the content (this browser's draft) as a new version */
  publish: (id: string, content: unknown, stamp: string) =>
    request<{ version: number; despliegue?: boolean }>(
      `/api/documentos/${id}/publicar`,
      send("POST", content, stamp),
    ),
  history: (id: string) =>
    request<HistoryVersion[]>(`/api/documentos/${id}/historial`),
  version: (id: string, version: number) =>
    request<HistoryVersion & { contenido: unknown }>(
      `/api/documentos/${id}/historial/${version}`,
    ),
  promotion: () => request<PromotionState>("/api/promocion"),
  /** No keepalive (it limits the body to 64 KB): images weigh more */
  sendPromotion: (
    action: PromotionAction,
    promotion: PromotionSubmission,
    stamp: string,
  ) =>
    request<PromotionState>("/api/promocion", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Sello": stamp },
      body: JSON.stringify({ accion: action, promocion: promotion }),
    }),
  /** Removes the promotion from the site; with `toDraft`, it stays in Edición (replacing what is there) */
  removePromotion: (toDraft: boolean, stamp: string) =>
    request<PromotionState>(`/api/promocion${toDraft ? "?pasar=1" : ""}`, {
      method: "DELETE",
      headers: { "X-Sello": stamp },
    }),
  restore: (id: string, version: number) =>
    request<{ version: number }>(
      `/api/documentos/${id}/restaurar`,
      send("POST", { version }),
    ),
};

/** «Hoy, 4:52 p. m.», «Ayer, 9:10 a. m.» or «26 de noviembre, 4:52 p. m.» (the site's time). */
export function relativeTime(iso: string) {
  const { locale, timeZone } = config();
  const zone = { timeZone } as const;
  const day = (d: Date) => d.toLocaleDateString("en-CA", zone);
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  const time = d.toLocaleTimeString(locale, {
    ...zone,
    hour: "numeric",
    minute: "2-digit",
  });
  if (day(d) === day(today)) return `Hoy, ${time}`;
  if (day(d) === day(yesterday)) return `Ayer, ${time}`;
  const shortDate = d.toLocaleDateString(locale, {
    ...zone,
    day: "numeric",
    month: "long",
    ...(d.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  });
  return `${shortDate}, ${time}`;
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(config().locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: config().timeZone,
  });
