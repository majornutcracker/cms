import { describe, expect, it } from "vitest";
import type { Store } from "./ports.ts";
import { createPublicApi } from "./public.ts";

const PUBLISHED = "a".repeat(32);
const DRAFT = "b".repeat(32);

const WEBP = "UklGRgAAAABXRUJQ";

/** A store with a published promotion that shows one image, and two images stored. */
const store = {
  promotion: {
    readPublished: async () => ({
      content: JSON.stringify({
        activa: true,
        indicador: "debajo",
        automatico: false,
        elementos: [{ tipo: "imagen", id: PUBLISHED, alt: "" }],
      }),
      stamp: "2026-12-13T10:00:00.000Z",
    }),
  },
  images: {
    // A webp header is enough for the response
    get: async () => ({ type: "image/webp", data: WEBP }),
  },
} as unknown as Store;

const image = (id: string, from = store) =>
  createPublicApi({ timeZone: "UTC" }).image(
    new Request(`https://example.com/api/promocion/imagen/${id}`),
    { store: from, params: { id } },
  );

describe("promotion images", () => {
  it("serves the published promotion's images", async () => {
    expect((await image(PUBLISHED)).status).toBe(200);
  });

  it("serves the bytes of a store that does not keep base64", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    for (const data of [bytes, new Response(bytes).body!]) {
      const r = await image(PUBLISHED, {
        ...store,
        images: {
          ...store.images,
          get: async () => ({ type: "image/webp", data }),
        },
      });
      expect(r.headers.get("Content-Type")).toBe("image/webp");
      expect(new Uint8Array(await r.arrayBuffer())).toEqual(bytes);
    }
  });

  it("not those of the draft being prepared in the editor", async () => {
    expect((await image(DRAFT)).status).toBe(404);
  });
});
