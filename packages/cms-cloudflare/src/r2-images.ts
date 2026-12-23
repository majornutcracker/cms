/**
 * The bytes of the promotion's images in R2, when the project has a bucket. D1 keeps one row per image
 * either way (cms_imagen: what exists and its type): with a bucket, its `datos` is empty and the bytes
 * are the object `cms/imagen/<id>`. An object without its row is never served.
 */
import type { NewImage } from "@majornutcracker/cms/server";
import { fromBase64 } from "@majornutcracker/cms/schema";

/** Key of an image in the bucket. It is stored data: it does not change. */
export const imageKey = (id: string) => `cms/imagen/${id}`;

/** `datos` of an image whose bytes are in the bucket. */
export const IN_BUCKET = "";

function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  // In pieces: an image has too many bytes for the arguments of one call
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function r2Images(bucket: R2Bucket | undefined) {
  /** The images are in R2 but the project lost its bucket: an error, not an image that does not exist. */
  const required = (id: string) => {
    if (!bucket)
      throw new Error(`image ${id} is in R2 and the BUCKET binding is missing`);
    return bucket;
  };
  return {
    /** Stores the images and returns what goes in their `datos`. */
    async put(images: NewImage[]) {
      if (!bucket) return (image: NewImage) => image.data;
      await Promise.all(
        images.map((i) =>
          bucket.put(imageKey(i.id), fromBase64(i.data), {
            httpMetadata: { contentType: i.type },
          }),
        ),
      );
      return () => IN_BUCKET;
    },

    /** The bytes of an image, or null if the object is gone. */
    async stream(id: string) {
      return (await required(id).get(imageKey(id)))?.body ?? null;
    },

    /** An image in base64, or null if the object is gone. */
    async base64(id: string) {
      const object = await required(id).get(imageKey(id));
      return object ? toBase64(await object.arrayBuffer()) : null;
    },

    /**
     * Deletes the images nobody uses any more, once D1 has let them go. It never fails: what was saved
     * is saved, and what stays in the bucket is not served.
     */
    async remove(ids: string[]) {
      if (!ids.length) return;
      try {
        await required(ids[0]).delete(ids.map(imageKey));
      } catch (e) {
        console.error(`images left in R2: ${ids.join(", ")}`, e);
      }
    },
  };
}
