import { describe, expect, it } from "vitest";
import { z } from "zod";
import { conflict, validationErrors } from "./documents.ts";
import type { DocumentStore } from "./ports.ts";
import { documentStamp } from "./protocol.ts";

/** Store that always returns the same stamp. */
const store = (
  row: { version: number; at: string; by: string } | null,
): DocumentStore => ({ getStamp: async () => row }) as unknown as DocumentStore;
const request = (x?: string) =>
  new Request("https://cms.test/api", {
    headers: x === undefined ? {} : { "X-Sello": x },
  });
const row = { version: 3, by: "ana@test", at: "2026-11-27T10:00:00.000Z" };

describe("conflict (X-Sello header)", () => {
  it("the header is required", async () => {
    expect((await conflict(store(row), "x", request()))?.status).toBe(428);
  });

  it("with the version editing started from, it goes on", async () => {
    expect(
      await conflict(store(row), "x", request(documentStamp(3))),
    ).toBeNull();
  });

  it("if someone else published since, 409 with who and when", async () => {
    const r = await conflict(store(row), "x", request(documentStamp(2)));
    expect(r?.status).toBe(409);
    expect(await r?.json()).toEqual({
      error: "conflicto",
      sello: documentStamp(3),
      por: "ana@test",
      en: "2026-11-27T10:00:00.000Z",
    });
  });

  it("a never published document has the stamp 0", async () => {
    expect(
      await conflict(store(null), "x", request(documentStamp(null))),
    ).toBeNull();
  });
});

describe("validation errors", () => {
  const schema = z.object({ a: z.object({ b: z.string() }) });

  it("null when valid", () => {
    expect(validationErrors(schema, { a: { b: "x" } })).toBeNull();
  });

  it("each error with its path", () => {
    expect(validationErrors(schema, { a: { b: 1 } })).toMatchObject([
      { ruta: "a.b" },
    ]);
  });
});
