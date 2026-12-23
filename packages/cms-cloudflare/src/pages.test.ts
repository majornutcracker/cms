import { describe, expect, it } from "vitest";
import {
  createPromotionSchemas,
  destination,
} from "@majornutcracker/cms/schema";
import { createPagesCms } from "./pages.ts";

const cms = createPagesCms({
  documents: [],
  schemaVersion: 1,
  migrate: (_id, doc) => doc,
  promotion: createPromotionSchemas(
    destination({ whatsappMessages: [], contacts: [] }),
  ),
});

describe("middleware", () => {
  it("applies to the whole API", async () => {
    let passed = false;
    const call = (headers: Record<string, string>) =>
      (cms.middleware as unknown as (c: unknown) => Promise<Response>)({
        request: new Request("http://localhost/api/x", {
          method: "POST",
          headers,
        }),
        env: { DEV_EMAIL: "dev@example.com" },
        data: {},
        next: async () => {
          passed = true;
          return new Response();
        },
      });
    const json = { "Content-Type": "application/json" };
    expect(
      (await call({ "Sec-Fetch-Site": "cross-site", ...json })).status,
    ).toBe(403);
    expect(passed).toBe(false);
    await call({ "Sec-Fetch-Site": "same-origin", ...json });
    expect(passed).toBe(true);
  });

  it("on localhost, only with DEV_EMAIL", async () => {
    const r = await (
      cms.middleware as unknown as (c: unknown) => Promise<Response>
    )({
      request: new Request("http://localhost/api/yo"),
      env: {},
      data: {},
      next: async () => new Response(),
    });
    expect(r.status).toBe(401);
  });

  it("a handler without the middleware in front lets nobody in", async () => {
    const r = await (
      cms.documents.publish as unknown as (c: unknown) => Promise<Response>
    )({
      request: new Request("http://localhost/api/documentos/x/publicar", {
        method: "POST",
      }),
      env: { DEV_EMAIL: "dev@example.com" },
      data: {},
      params: { id: "x" },
      waitUntil: () => {},
    });
    expect(r.status).toBe(401);
  });

  it("outside localhost and without Access, nobody gets in", async () => {
    const r = await (
      cms.middleware as unknown as (c: unknown) => Promise<Response>
    )({
      request: new Request("https://cms.example.com/api/yo"),
      env: {},
      data: {},
      next: async () => new Response(),
    });
    expect(r.status).toBe(401);
  });
});

describe("without the promotion module", () => {
  it("its routes do not exist", async () => {
    const { promotion } = createPagesCms({
      documents: [],
      schemaVersion: 1,
      migrate: (_id, doc) => doc,
    });
    for (const f of [promotion.get, promotion.save, promotion.remove]) {
      const r = await (f as unknown as (c: unknown) => Promise<Response>)({
        request: new Request("http://localhost/api/promocion"),
        env: {},
        data: { user: "ana@test" },
        params: {},
      });
      expect(r.status).toBe(404);
    }
  });
});
