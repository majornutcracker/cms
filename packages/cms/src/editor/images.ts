/**
 * Images of the promotion: before uploading them, the browser shrinks them (at most MAX_SIDE px per
 * side, enough for a flyer on a large screen) and turns them into WebP, lowering the quality until
 * they are below the recommended size. That way each one stays at hundreds of KB and does not weigh on D1.
 */
import {
  MAX_IMAGE_BYTES,
  RECOMMENDED_IMAGE_BYTES,
  type ImageType,
} from "../schema/promotion.ts";
import { config } from "./config.ts";

/** Longest side of an uploaded image */
export const MAX_SIDE = 1600;
/** Qualities tried, from best to lowest */
const QUALITIES = [0.86, 0.78, 0.7, 0.62, 0.54];

export type PreparedImage = {
  /** Base64, without the data: prefix */
  data: string;
  type: ImageType;
  width: number;
  height: number;
  bytes: number;
};

/** «340 KB», «1,2 MB» */
export const formatBytes = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toLocaleString(config().locale, { maximumFractionDigits: 1 })} MB`;

/** Size after shrinking so that the longest side is at most `side`. */
export function fitSize(width: number, height: number, side = MAX_SIDE) {
  const e = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * e)),
    height: Math.max(1, Math.round(height * e)),
  };
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((ok) => c.toBlob(ok, type, q));

const toBase64 = (b: Blob) =>
  new Promise<string>((ok, wrong) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => wrong(r.error);
    r.readAsDataURL(b);
  });

/**
 * Prepares a file for the promotion. Fails with a message to show if it is not an image or if, even
 * shrunk, it does not get below the maximum.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type))
    throw new Error("Usa una imagen PNG, JPG o WebP.");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("No se pudo leer la imagen.");
  }
  let side = MAX_SIDE;
  for (let attempt = 0; attempt < 3; attempt++) {
    const m = fitSize(bmp.width, bmp.height, side);
    const canvas = document.createElement("canvas");
    canvas.width = m.width;
    canvas.height = m.height;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, m.width, m.height);
    let best: Blob | null = null;
    for (const q of QUALITIES) {
      // A browser that cannot make WebP returns PNG: then, JPEG
      let b = await toBlob(canvas, "image/webp", q);
      if (!b || b.type !== "image/webp")
        b = await toBlob(canvas, "image/jpeg", q);
      if (!b) continue;
      best = b;
      if (b.size <= RECOMMENDED_IMAGE_BYTES) break;
    }
    if (best && best.size <= MAX_IMAGE_BYTES) {
      bmp.close();
      return {
        data: await toBase64(best),
        type: best.type as ImageType,
        width: m.width,
        height: m.height,
        bytes: best.size,
      };
    }
    // Not even with the lowest quality: smaller
    side = Math.round(side * 0.75);
  }
  bmp.close();
  throw new Error("La imagen pesa demasiado aun reducida. Prueba con otra.");
}
