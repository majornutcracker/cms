/**
 * Images of the promotion: before uploading them, the browser shrinks them (at most MAX_SIDE px per
 * side, enough for a flyer on a large screen) and turns them into WebP, lowering the quality until
 * they are below the recommended size. That way each one stays at hundreds of KB and does not weigh on D1.
 */
import {
  MAX_IMAGE_BYTES as BYTES_MAX,
  RECOMMENDED_IMAGE_BYTES as BYTES_RECOMENDADOS,
  type ImageType as TipoImagen,
} from "../schema/promotion.ts";
import { config } from "./config.ts";

/** Longest side of an uploaded image */
export const MAX_SIDE = 1600;
/** Qualities tried, from best to lowest */
const CALIDADES = [0.86, 0.78, 0.7, 0.62, 0.54];

export type PreparedImage = {
  /** Base64, without the data: prefix */
  datos: string;
  tipo: TipoImagen;
  ancho: number;
  alto: number;
  bytes: number;
};

/** «340 KB», «1,2 MB» */
export const formatBytes = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toLocaleString(config().locale, { maximumFractionDigits: 1 })} MB`;

/** Size after shrinking so that the longest side is at most `lado`. */
export function fitSize(ancho: number, alto: number, lado = MAX_SIDE) {
  const e = Math.min(1, lado / Math.max(ancho, alto));
  return {
    ancho: Math.max(1, Math.round(ancho * e)),
    alto: Math.max(1, Math.round(alto * e)),
  };
}

const aBlob = (c: HTMLCanvasElement, tipo: string, q: number) =>
  new Promise<Blob | null>((ok) => c.toBlob(ok, tipo, q));

const aBase64 = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => mal(r.error);
    r.readAsDataURL(b);
  });

/**
 * Prepares a file for the promotion. Fails with a message to show if it is not an image or if, even
 * shrunk, it does not get below the maximum.
 */
export async function prepareImage(archivo: File): Promise<PreparedImage> {
  if (!/^image\/(png|jpeg|webp)$/.test(archivo.type))
    throw new Error("Usa una imagen PNG, JPG o WebP.");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(archivo);
  } catch {
    throw new Error("No se pudo leer la imagen.");
  }
  let lado = MAX_SIDE;
  for (let intento = 0; intento < 3; intento++) {
    const m = fitSize(bmp.width, bmp.height, lado);
    const lienzo = document.createElement("canvas");
    lienzo.width = m.ancho;
    lienzo.height = m.alto;
    lienzo.getContext("2d")!.drawImage(bmp, 0, 0, m.ancho, m.alto);
    let mejor: Blob | null = null;
    for (const q of CALIDADES) {
      // A browser that cannot make WebP returns PNG: then, JPEG
      let b = await aBlob(lienzo, "image/webp", q);
      if (!b || b.type !== "image/webp")
        b = await aBlob(lienzo, "image/jpeg", q);
      if (!b) continue;
      mejor = b;
      if (b.size <= BYTES_RECOMENDADOS) break;
    }
    if (mejor && mejor.size <= BYTES_MAX) {
      bmp.close();
      return {
        datos: await aBase64(mejor),
        tipo: mejor.type as TipoImagen,
        ancho: m.ancho,
        alto: m.alto,
        bytes: mejor.size,
      };
    }
    // Not even with the lowest quality: smaller
    lado = Math.round(lado * 0.75);
  }
  bmp.close();
  throw new Error("La imagen pesa demasiado aun reducida. Prueba con otra.");
}
