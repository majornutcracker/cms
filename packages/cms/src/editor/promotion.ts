/**
 * The promotion in the panel (Avisos tab): what is edited, how it comes from what the server has and
 * how it is sent. There are two sides: Edición (what is being prepared) and the published one.
 */
import type { PromotionSubmission } from "../schema/promotion-schema.ts";
import type {
  ImageType,
  Indicator,
  IndicatorTone,
  PromotionButton,
} from "../schema/promotion.ts";
import type { PromotionState } from "./api.ts";

export type EditableImage = {
  tipo: "imagen";
  /** For React's lists and the open element */
  key: string;
  /** Already on the server: its id */
  id?: string;
  datos: string;
  formato: ImageType;
  ancho: number;
  alto: number;
  bytes: number;
  alt: string;
  tono?: IndicatorTone;
  boton?: PromotionButton;
  hasta?: string;
};
export type EditableNotice = {
  tipo: "texto";
  key: string;
  antetitulo?: string;
  titulo: string;
  cuerpo: string;
  boton?: PromotionButton;
  hasta?: string;
};
export type EditableElement = EditableImage | EditableNotice;
export type EditablePromotion = {
  indicador: Indicator;
  automatico: boolean;
  elementos: EditableElement[];
};

/** A side as it is on the server, to edit it (empty if there is nothing). */
export function fromServer(
  e: PromotionState,
  side: "edicion" | "publicada",
): EditablePromotion {
  const p = e[side]?.promocion;
  if (!p) return { indicador: "debajo", automatico: true, elementos: [] };
  return {
    indicador: p.indicador,
    automatico: p.automatico,
    elementos: p.elementos.flatMap((x): EditableElement[] => {
      if (x.tipo === "texto") return [{ ...x, key: crypto.randomUUID() }];
      const img = e.imagenes[x.id];
      if (!img) return [];
      return [
        {
          ...x,
          key: x.id,
          datos: img.datos,
          formato: img.tipo,
          bytes: Math.floor((img.datos.length * 3) / 4),
        },
      ];
    }),
  };
}

/**
 * What is sent: the images the server has, by their id; the others, with their data. `known` are
 * the ids the server has today: an image brought from the published side may have been deleted later
 * (when removed from there), and then it travels again with its data.
 */
export const toRequest = (
  p: EditablePromotion,
  active: boolean,
  known?: Set<string>,
): PromotionSubmission => ({
  activa: active,
  indicador: p.indicador,
  automatico: p.automatico,
  elementos: p.elementos.map((e) =>
    e.tipo === "texto"
      ? {
          tipo: "texto",
          ...(e.antetitulo?.trim() ? { antetitulo: e.antetitulo } : {}),
          titulo: e.titulo,
          cuerpo: e.cuerpo,
          ...(e.boton ? { boton: e.boton } : {}),
          ...(e.hasta ? { hasta: e.hasta } : {}),
        }
      : {
          tipo: "imagen",
          ...(e.id && (!known || known.has(e.id))
            ? { id: e.id }
            : { datos: e.datos, formato: e.formato }),
          alt: e.alt,
          ancho: e.ancho,
          alto: e.alto,
          ...(e.tono ? { tono: e.tono } : {}),
          ...(e.boton ? { boton: e.boton } : {}),
          ...(e.hasta ? { hasta: e.hasta } : {}),
        },
  ),
});

/** To compare two states without loading the base64. */
export const fingerprint = (p: EditablePromotion) => {
  const submission = toRequest(p, false);
  return JSON.stringify({
    ...submission,
    elementos: submission.elementos.map((e, i) =>
      e.tipo === "imagen" && e.datos ? { ...e, datos: p.elementos[i].key } : e,
    ),
  });
};

/** Is it the same promotion? */
export const sameContent = (a: EditablePromotion, b: EditablePromotion) =>
  fingerprint(a) === fingerprint(b);
