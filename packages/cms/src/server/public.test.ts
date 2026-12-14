import { describe, expect, it } from "vitest";
import type { Store } from "./ports.ts";
import { createPublicApi } from "./public.ts";

const PUBLISHED = "a".repeat(32);
const DRAFT = "b".repeat(32);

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
    get: async () => ({ type: "image/webp", data: "UklGRgAAAABXRUJQ" }),
  },
} as unknown as Store;

const image = (id: string) =>
  createPublicApi({ timeZone: "UTC" }).image(
    new Request(`https://example.com/api/promocion/imagen/${id}`),
    { store, params: { id } },
  );

describe("promotion images", () => {
  it("serves the published promotion's images", async () => {
    expect((await image(PUBLISHED)).status).toBe(200);
  });

  it("not those of the draft being prepared in the editor", async () => {
    expect((await image(DRAFT)).status).toBe(404);
  });
});
