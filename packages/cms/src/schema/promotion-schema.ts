/**
 * Schemas to publish a promotion. A button's destination depends on each site (its WhatsApp messages,
 * its contacts), so the site builds them with its own `destination`.
 */
import { z } from "zod";
import { body, line } from "./fields.ts";
import { schemaMessages as m } from "./messages.ts";
import {
  IMAGE_ID,
  IMAGE_TYPES,
  INDICATORS,
  INDICATOR_TONES,
  MAX_ELEMENTS,
  MAX_IMAGE_BASE64,
  type Promotion,
} from "./promotion.ts";

/** Builds the promotion schemas with the site's button `destination`. */
export function createPromotionSchemas(destination: z.ZodType<string, string>) {
  const size = z.number().int().min(1).max(6000);

  /** Optional button of each element: WhatsApp, a page or a link. */
  const button = z.object({ texto: line(40), destino: destination }).optional();

  /** Date as YYYY-MM-DD (in the site's time zone). */
  const date = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: () => m().invalidDate });

  /** What every element has: its button and its last day (optional). */
  const common = { boton: button, hasta: date.optional() };

  /** What comes with each image: its description, the indicator color and, if wanted, a button. */
  const imageData = {
    tipo: z.literal("imagen"),
    /** Alternative text: what the flyer says or shows (screen readers read it) */
    alt: line(160),
    ancho: size,
    alto: size,
    tono: z.enum(INDICATOR_TONES).optional(),
    ...common,
  };

  /** A written notice: limited Markdown (paragraphs, lists and links) and variables. */
  const textNotice = z.object({
    tipo: z.literal("texto"),
    antetitulo: line(40).optional(),
    titulo: line(80),
    cuerpo: body(1200),
    ...common,
  });

  /** Published without elements makes no sense. */
  const elementIfActive = (
    p: { activa: boolean; elementos: unknown[] },
    ctx: z.RefinementCtx,
  ) => {
    if (p.activa && !p.elementos.length)
      ctx.addIssue({
        code: "custom",
        path: ["elementos"],
        message: m().emptyPublishedPromotion,
      });
  };

  const general = {
    activa: z.boolean(),
    indicador: z.enum(INDICATORS),
    automatico: z.boolean(),
  };

  /** What is published (what the site reads, with images by id). */
  const promotion = z
    .object({
      ...general,
      elementos: z
        .array(
          z.discriminatedUnion("tipo", [
            z.object({ ...imageData, id: z.string().regex(IMAGE_ID) }),
            textNotice,
          ]),
        )
        .max(MAX_ELEMENTS),
    })
    .superRefine(elementIfActive);
  // The schema and the type in promotion.ts must match
  const _sameType: Promotion = {} as z.infer<typeof promotion>;
  void _sameType;

  /**
   * What the editor sends to publish: each new image with its data (base64, without the `data:`
   * prefix), or an already published one by its id; written notices as they are.
   */
  const submission = z
    .object({
      ...general,
      elementos: z
        .array(
          z.discriminatedUnion("tipo", [
            z
              .object({
                ...imageData,
                id: z.string().regex(IMAGE_ID).optional(),
                tipo: z.literal("imagen"),
                formato: z.enum(IMAGE_TYPES).optional(),
                datos: z
                  .string()
                  .max(MAX_IMAGE_BASE64, { error: () => m().imageTooLarge })
                  .regex(/^[A-Za-z0-9+/]+=*$/, {
                    error: () => m().invalidImage,
                  })
                  .optional(),
              })
              .refine((i) => !!i.id !== !!i.datos, {
                error: () => m().invalidImage,
              })
              .refine((i) => !i.datos || !!i.formato, {
                error: () => m().missingImageFormat,
              }),
            textNotice,
          ]),
        )
        .max(MAX_ELEMENTS, { error: () => m().maxElements(MAX_ELEMENTS) }),
    })
    .superRefine(elementIfActive);

  return { promotion, submission };
}

export type PromotionSchemas = ReturnType<typeof createPromotionSchemas>;
export type PromotionSubmission = z.infer<PromotionSchemas["submission"]>;
