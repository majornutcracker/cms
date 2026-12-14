/**
 * Promotion (the «avisos» popup): one element or a carousel of up to 4, each an image (a flyer) or a
 * written notice. Everything here works without zod (constants, types and helpers): the site's
 * functions use it and must stay light. The schemas to publish are in promotion-schema.ts.
 *
 * The field names and values (`activa`, `elementos`, `tipo: "imagen"`…) are the stored data and the
 * API's contract: they stay as they are.
 */

/** Elements per promotion: one, or a carousel of up to 4. */
export const MAX_ELEMENTS = 4;
/** Recommended size per image (the editor warns above it) */
export const RECOMMENDED_IMAGE_BYTES = 500_000;
/** Maximum size per image (the server rejects bigger ones) */
export const MAX_IMAGE_BYTES = 1_000_000;
/** Length of the base64 of an image of MAX_IMAGE_BYTES */
export const MAX_IMAGE_BASE64 = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
/** Accepted formats (the server also checks the first bytes of each image) */
export const IMAGE_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
/** Id of an image: 32 random hex characters (it also goes in its URL, with an immutable cache) */
export const IMAGE_ID = /^[a-f0-9]{32}$/;
/** Where the carousel indicator (dots and arrows) goes: below, or floating over the element */
export const INDICATORS = ["debajo", "flotante"] as const;
export type Indicator = (typeof INDICATORS)[number];
/** Color of the floating indicator over an image: dark for light images, light for dark ones */
export const INDICATOR_TONES = ["oscuro", "claro"] as const;
export type IndicatorTone = (typeof INDICATOR_TONES)[number];
/** Seconds each element shows when the carousel advances on its own */
export const SECONDS_PER_ELEMENT = 6;

/** Button of an element: WhatsApp, a page or a link (a destination like the buttons'). */
export type PromotionButton = { texto: string; destino: string };

/** What every element has: its button and its last day (included, YYYY-MM-DD in the site's time zone). */
type Common = {
  boton?: PromotionButton;
  /** Last day it shows; without it, while the promotion is published */
  hasta?: string;
};

/** A published image (flyer). */
export type PromotionImage = Common & {
  tipo: "imagen";
  id: string;
  /** Alternative text: what the flyer says or shows (screen readers read it) */
  alt: string;
  ancho: number;
  alto: number;
  /** Color of the indicator when it floats over this image (dark by default) */
  tono?: IndicatorTone;
};

/** A written notice: like a legal text (limited Markdown and variables). */
export type PromotionText = Common & {
  tipo: "texto";
  antetitulo?: string;
  titulo: string;
  cuerpo: string;
};

export type PromotionElement = PromotionImage | PromotionText;

/** What is published (what the site reads, with images by id). */
export type Promotion = {
  activa: boolean;
  indicador: Indicator;
  /** The carousel advances on its own (never with «reduce motion») */
  automatico: boolean;
  elementos: PromotionElement[];
};

/** Response of the site's GET /api/promocion: the promotion and its stamp (when it was published). */
export type PublicPromotion = Promotion & { sello: string };

/**
 * A stored promotion in its current shape. The first ones (before written notices) only had `imagenes`:
 * they become image elements, with the indicator below and auto-advance. The last day used to be one
 * for everything (`hasta`): it goes to each element that does not have its own.
 */
export function normalizePromotion(x: unknown): Promotion {
  const p = x as Partial<Promotion> & {
    imagenes?: Omit<PromotionImage, "tipo">[];
    hasta?: string | null;
  };
  const elements: PromotionElement[] =
    p.elementos ??
    (p.imagenes ?? []).map((i) => ({ ...i, tipo: "imagen" as const }));
  return {
    activa: !!p.activa,
    indicador: p.indicador ?? "debajo",
    automatico: p.automatico ?? true,
    elementos: p.hasta
      ? elements.map((e) => ({ hasta: p.hasta!, ...e }))
      : elements,
  };
}

/** Ids of the images a promotion uses. */
export const imageIds = (p: Promotion) =>
  p.elementos.flatMap((e) => (e.tipo === "imagen" ? [e.id] : []));

/** Today in a time zone, YYYY-MM-DD. */
export const todayIn = (timeZone: string, now = new Date()) =>
  now.toLocaleDateString("en-CA", { timeZone });

/** Is its last day over (in the site's time zone)? */
export const isExpired = (
  element: { hasta?: string },
  timeZone: string,
  now = new Date(),
) => !!element.hasta && element.hasta < todayIn(timeZone, now);

/** The elements shown today: those of a published promotion whose last day is not over. */
export const currentElements = (
  p: Promotion,
  timeZone: string,
  now = new Date(),
) => (p.activa ? p.elementos.filter((e) => !isExpired(e, timeZone, now)) : []);

/** Does it show today? Published and with at least one current element. */
export const isCurrent = (p: Promotion, timeZone: string, now = new Date()) =>
  currentElements(p, timeZone, now).length > 0;

/**
 * The real format of an image from its first bytes (what the uploader says is not trusted): WebP
 * (RIFF…WEBP), PNG or JPEG. null if none of them.
 */
export function detectImageType(b: Uint8Array): ImageType | null {
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...b.subarray(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b[0] === 0x89 && ascii(1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a)
    return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}

/** Bytes of a base64 string (without the data: prefix). */
export function fromBase64(data: string): Uint8Array<ArrayBuffer> {
  const bin = atob(data);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * What to do with what the editor sends:
 * - `guardar`: it stays in the draft (Edición); what is published does not change;
 * - `publicar`: it replaces what is published (and stays the same in the draft);
 * - `corregir`: it changes what is published from its own tab; the draft does not change.
 */
export const PROMOTION_ACTIONS = ["guardar", "publicar", "corregir"] as const;
export type PromotionAction = (typeof PROMOTION_ACTIONS)[number];
