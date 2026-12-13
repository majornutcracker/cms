/**
 * Actions of the buttons (the `destino` schema): what kind of destination it is, the sections it can
 * scroll down to and whether the destination still exists.
 */
import {
  CUSTOM_MESSAGE as PROPIO,
  MAX_CUSTOM_MESSAGE as MAX_MENSAJE,
} from "../schema/fields.ts";
import { config } from "./config.ts";
import { PAGES } from "./documents.ts";
import type { Page as Pagina } from "./model.ts";

export type ActionKind =
  "pagina" | "seccion" | "externo" | "whatsapp" | "contacto";

/** Destinations from the shared info: the email and the Facebook page. */
export const CONTACTS = () => config().contacts;

/** Name of each shared WhatsApp message. */
export const MESSAGE_NAMES = () => config().whatsappMessages.names;

/** Pages a button can lead to (not the 404). */
export const DESTINATIONS = () =>
  PAGES().filter((p) => !config().notDestinations.includes(p.id));

const NOMBRE_SECCION = (tipo: string) => config().sections.names[tipo];

export const actionKind = (v: string): ActionKind =>
  v.startsWith("contacto:")
    ? "contacto"
    : v.startsWith("whatsapp:")
      ? "whatsapp"
      : v.startsWith("https:")
        ? "externo"
        : v.startsWith("#")
          ? "seccion"
          : "pagina";

const sinFormato = (t: string) => t.replace(/\*\*/g, "").replace(/\n/g, " ");

/** Anchor (the id) and name of each section of a page. */
export function sectionsOf(p: Pagina | undefined) {
  return (p?.secciones ?? []).map((s) => {
    const titulo =
      "titulo" in s && typeof s.titulo === "string" && s.titulo
        ? sinFormato(s.titulo)
        : null;
    return {
      ancla: s.id,
      nombre: titulo
        ? `${titulo} (${NOMBRE_SECCION(s.tipo)})`
        : NOMBRE_SECCION(s.tipo),
      /** To show on two lines: the title (or the type, if it has none) and the type */
      titulo: titulo ?? NOMBRE_SECCION(s.tipo),
      tipo: NOMBRE_SECCION(s.tipo),
      oculta: !s.visible,
    };
  });
}

/** A warning if the destination no longer exists (a deleted section, a page that is gone). */
export function actionProblem(
  v: string,
  docs: Record<string, unknown>,
  paginaActual?: Pagina,
): string | null {
  const t = actionKind(v);
  if (t === "whatsapp" && v.startsWith(`whatsapp:${PROPIO}`)) {
    const texto = v.slice(`whatsapp:${PROPIO}`.length);
    if (!texto.trim()) return "Escribe el mensaje";
    if (texto.length > MAX_MENSAJE) return `Máximo ${MAX_MENSAJE} caracteres`;
  }
  if (t === "seccion") {
    const a = v.slice(1);
    return sectionsOf(paginaActual).some((s) => s.ancla === a)
      ? null
      : "Esta sección ya no existe en la página";
  }
  if (t === "pagina") {
    const [ruta, ancla] = v.split("#");
    const p = DESTINATIONS().find((x) => x.ruta === ruta);
    if (!p) return "Esta página no existe";
    if (
      ancla &&
      !sectionsOf(docs[p.id] as Pagina).some((s) => s.ancla === ancla)
    )
      return "Esa sección ya no existe en la página";
  }
  return null;
}

/** Domain of a valid external link («facebook.com»), or null. */
export function domainOf(v: string) {
  const m = /^https:\/\/([^\s/]+\.[^\s/]+)/.exec(v);
  return m ? m[1].replace(/^www\./, "") : null;
}

/** What the person types → an https link: adds the scheme if missing and turns http into https. */
export function normalizeUrl(v: string) {
  const t = v.trim();
  if (!t) return t;
  if (/^https:\/\//i.test(t)) return t;
  if (/^http:\/\//i.test(t)) return `https://${t.slice(7)}`;
  if (/^[^\s/]+\.[^\s]+$/.test(t)) return `https://${t}`;
  return t;
}

/**
 * What is typed in «Dirección», always as an external link: even half typed («faceb») it is saved
 * with https:// so the button does not stop being an external link.
 */
export function asLink(v: string) {
  const n = normalizeUrl(v);
  if (/^https:\/\//i.test(n)) return n;
  const t = v.trim().replace(/^https?:\/*/i, "");
  return `https://${t}`;
}

/** What a button does, in one sentence: «Lleva a Conócenos › Valores». */
export function actionSummary(
  v: string,
  docs: Record<string, unknown>,
  paginaActual?: Pagina,
): string {
  const t = actionKind(v);
  if (t === "contacto")
    return v === "contacto:correo"
      ? "Abre el correo para escribir a la dirección de la información compartida"
      : "Abre el Facebook de la información compartida en otra pestaña";
  if (t === "whatsapp" && v.startsWith(`whatsapp:${PROPIO}`))
    return "Abre WhatsApp con un mensaje propio";
  if (t === "whatsapp")
    return `Abre WhatsApp con el mensaje ${(MESSAGE_NAMES()[v.slice(9)] ?? v.slice(9)).toLowerCase()}`;
  if (t === "externo") {
    const d = domainOf(v);
    return d ? `Abre ${d} en otra pestaña` : "Escribe la dirección del enlace";
  }
  if (t === "seccion") {
    const s = sectionsOf(paginaActual).find((x) => x.ancla === v.slice(1));
    return s ? `Baja a «${s.titulo}»` : "Elige una sección";
  }
  const [ruta, ancla] = v.split("#");
  const p = DESTINATIONS().find((x) => x.ruta === ruta);
  if (!p) return "Elige una página";
  const s = ancla
    ? sectionsOf(docs[p.id] as Pagina).find((x) => x.ancla === ancla)
    : null;
  return s ? `Lleva a ${p.nombre} › «${s.titulo}»` : `Lleva a ${p.nombre}`;
}
