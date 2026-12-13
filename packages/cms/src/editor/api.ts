import type { PromotionSubmission as EnvioPromocion } from "../schema/promotion-schema.ts";
import type {
  ImageType as TipoImagen,
  Promotion as Promocion,
  PromotionAction as AccionPromocion,
} from "../schema/promotion.ts";
import { config } from "./config.ts";
import type { DocumentKind as ClaseDocumento } from "./config.ts";

export type FieldError = { ruta: string; mensaje: string };

export type DocumentSummary = {
  id: string;
  nombre: string;
  clase: ClaseDocumento;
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
  cuerpo: { error?: string; errores?: FieldError[] } & Partial<Conflict>;
  constructor(
    status: number,
    cuerpo: { error?: string; errores?: FieldError[] } & Partial<Conflict>,
  ) {
    super(`API ${status}: ${cuerpo.error ?? ""}`);
    this.status = status;
    this.cuerpo = cuerpo;
  }
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const r = await fetch(ruta, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, cuerpo);
  return cuerpo as T;
}

/** `sello`: the state of the document this tab knows; if it changed on the server, it answers 409. */
const enviar = (
  metodo: string,
  cuerpo?: unknown,
  sello?: string,
): RequestInit => ({
  method: metodo,
  // Let the save finish even if the tab is closed (documents weigh less than 64 KB)
  keepalive: true,
  headers: {
    "Content-Type": "application/json",
    ...(sello !== undefined ? { "X-Sello": sello } : {}),
  },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});

/** Promotion of one side (Edición or published), when it was saved or published and by whom. */
export type PromotionSide = { promocion: Promocion; en: string; por: string };
/** The published promotion and the one in Edición (Avisos tab), with the data of its images. */
export type PromotionState = {
  publicada: PromotionSide | null;
  edicion: PromotionSide | null;
  imagenes: Record<string, { tipo: TipoImagen; datos: string }>;
};

export const api = {
  yo: () => pedir<{ correo: string }>("/api/yo"),
  documentos: () => pedir<DocumentSummary[]>("/api/documentos"),
  documento: (id: string) => pedir<DocumentDetail>(`/api/documentos/${id}`),
  /** Publishes the content (this browser's draft) as a new version */
  publicar: (id: string, contenido: unknown, sello: string) =>
    pedir<{ version: number; despliegue?: boolean }>(
      `/api/documentos/${id}/publicar`,
      enviar("POST", contenido, sello),
    ),
  historial: (id: string) =>
    pedir<HistoryVersion[]>(`/api/documentos/${id}/historial`),
  version: (id: string, version: number) =>
    pedir<HistoryVersion & { contenido: unknown }>(
      `/api/documentos/${id}/historial/${version}`,
    ),
  promocion: () => pedir<PromotionState>("/api/promocion"),
  /** No keepalive (it limits the body to 64 KB): images weigh more */
  enviarPromocion: (
    accion: AccionPromocion,
    promocion: EnvioPromocion,
    sello: string,
  ) =>
    pedir<PromotionState>("/api/promocion", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Sello": sello },
      body: JSON.stringify({ accion, promocion }),
    }),
  /** Removes the promotion from the site; with `pasar`, it stays in Edición (replacing what is there) */
  quitarPromocion: (pasar: boolean, sello: string) =>
    pedir<PromotionState>(`/api/promocion${pasar ? "?pasar=1" : ""}`, {
      method: "DELETE",
      headers: { "X-Sello": sello },
    }),
  restaurar: (id: string, version: number) =>
    pedir<{ version: number }>(
      `/api/documentos/${id}/restaurar`,
      enviar("POST", { version }),
    ),
};

/** «Hoy, 4:52 p. m.», «Ayer, 9:10 a. m.» or «26 de noviembre, 4:52 p. m.» (the site's time). */
export function relativeTime(iso: string) {
  const { locale, timeZone } = config();
  const zona = { timeZone } as const;
  const dia = (d: Date) => d.toLocaleDateString("en-CA", zona);
  const d = new Date(iso);
  const hoy = new Date();
  const ayer = new Date(hoy.getTime() - 86_400_000);
  const hora = d.toLocaleTimeString(locale, {
    ...zona,
    hour: "numeric",
    minute: "2-digit",
  });
  if (dia(d) === dia(hoy)) return `Hoy, ${hora}`;
  if (dia(d) === dia(ayer)) return `Ayer, ${hora}`;
  const fechaCorta = d.toLocaleDateString(locale, {
    ...zona,
    day: "numeric",
    month: "long",
    ...(d.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}),
  });
  return `${fechaCorta}, ${hora}`;
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(config().locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: config().timeZone,
  });
