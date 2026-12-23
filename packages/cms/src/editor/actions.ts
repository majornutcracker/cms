/**
 * Actions of the buttons (the `destino` schema): what kind of destination it is, the sections it can
 * scroll down to and whether the destination still exists.
 */
import {
  CUSTOM_MESSAGE,
  MAX_CUSTOM_MESSAGE,
} from "../schema/custom-message.ts";
import { config } from "./config.ts";
import { PAGES } from "./documents.ts";
import type { Page } from "./model.ts";

export type ActionKind =
  "pagina" | "seccion" | "externo" | "whatsapp" | "contacto";

/** Destinations from the shared info: the email and the Facebook page. */
export const CONTACTS = () => config().contacts;

/** Name of each shared WhatsApp message. */
export const MESSAGE_NAMES = () => config().whatsappMessages.names;

/** Pages a button can lead to (not the 404). */
export const DESTINATIONS = () =>
  PAGES().filter((p) => !config().notDestinations.includes(p.id));

const SECTION_NAME = (type: string) => config().sections.names[type];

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

const unformatted = (t: string) => t.replace(/\*\*/g, "").replace(/\n/g, " ");

/** Anchor (the id) and name of each section of a page. */
export function sectionsOf(p: Page | undefined) {
  return (p?.secciones ?? []).map((s) => {
    const title =
      "titulo" in s && typeof s.titulo === "string" && s.titulo
        ? unformatted(s.titulo)
        : null;
    return {
      anchor: s.id,
      name: title ? `${title} (${SECTION_NAME(s.tipo)})` : SECTION_NAME(s.tipo),
      /** To show on two lines: the title (or the type, if it has none) and the type */
      title: title ?? SECTION_NAME(s.tipo),
      type: SECTION_NAME(s.tipo),
      hidden: !s.visible,
    };
  });
}

/** A warning if the destination no longer exists (a deleted section, a page that is gone). */
export function actionProblem(
  v: string,
  docs: Record<string, unknown>,
  currentPage?: Page,
): string | null {
  const t = actionKind(v);
  if (t === "whatsapp" && v.startsWith(`whatsapp:${CUSTOM_MESSAGE}`)) {
    const text = v.slice(`whatsapp:${CUSTOM_MESSAGE}`.length);
    if (!text.trim()) return "Escribe el mensaje";
    if (text.length > MAX_CUSTOM_MESSAGE)
      return `Máximo ${MAX_CUSTOM_MESSAGE} caracteres`;
  }
  if (t === "seccion") {
    const a = v.slice(1);
    return sectionsOf(currentPage).some((s) => s.anchor === a)
      ? null
      : "Esta sección ya no existe en la página";
  }
  if (t === "pagina") {
    const [route, anchor] = v.split("#");
    const p = DESTINATIONS().find((x) => x.route === route);
    if (!p) return "Esta página no existe";
    if (
      anchor &&
      !sectionsOf(docs[p.id] as Page).some((s) => s.anchor === anchor)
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
  // Looks like a domain (example.com/path): no spaces, and a dot with something on both sides and no
  // slash before it. Without a regex, which would backtrack on long runs of dots.
  const dot = t.indexOf(".");
  const slash = t.indexOf("/");
  if (
    !/\s/.test(t) &&
    dot > 0 &&
    dot < t.length - 1 &&
    (slash === -1 || slash > dot)
  )
    return `https://${t}`;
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
  currentPage?: Page,
): string {
  const t = actionKind(v);
  if (t === "contacto")
    return v === "contacto:correo"
      ? "Abre el correo para escribir a la dirección de la información compartida"
      : "Abre el Facebook de la información compartida en otra pestaña";
  if (t === "whatsapp" && v.startsWith(`whatsapp:${CUSTOM_MESSAGE}`))
    return "Abre WhatsApp con un mensaje propio";
  if (t === "whatsapp")
    return `Abre WhatsApp con el mensaje ${(MESSAGE_NAMES()[v.slice(9)] ?? v.slice(9)).toLowerCase()}`;
  if (t === "externo") {
    const d = domainOf(v);
    return d ? `Abre ${d} en otra pestaña` : "Escribe la dirección del enlace";
  }
  if (t === "seccion") {
    const s = sectionsOf(currentPage).find((x) => x.anchor === v.slice(1));
    return s ? `Baja a «${s.title}»` : "Elige una sección";
  }
  const [route, anchor] = v.split("#");
  const p = DESTINATIONS().find((x) => x.route === route);
  if (!p) return "Elige una página";
  const s = anchor
    ? sectionsOf(docs[p.id] as Page).find((x) => x.anchor === anchor)
    : null;
  return s ? `Lleva a ${p.name} › «${s.title}»` : `Lleva a ${p.name}`;
}
