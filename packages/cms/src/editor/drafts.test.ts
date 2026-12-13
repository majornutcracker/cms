import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteDraft, saveDraft, idFromKey, readDraft } from "./drafts.ts";
import "./fixtures/config.ts";

/** localStorage de prueba (vitest corre en Node) */
function fakeStorage(full = false) {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error("QuotaExceededError");
      m.set(k, v);
    },
    removeItem: (k: string) => void m.delete(k),
  };
}

const b = {
  contenido: { a: 1 },
  version: 3,
  editadoEn: "2026-11-27T12:00:00Z",
};

describe("drafts in the browser", () => {
  beforeEach(() => {
    Object.assign(globalThis, { localStorage: fakeStorage() });
  });
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("saves, reads and deletes one draft per document", () => {
    expect(saveDraft("home", b)).toBe(true);
    expect(readDraft("home")).toEqual(b);
    expect(readDraft("about")).toBeNull();
    deleteDraft("home");
    expect(readDraft("home")).toBeNull();
  });
  it("if the browser does not allow saving, it says so without breaking", () => {
    Object.assign(globalThis, { localStorage: fakeStorage(true) });
    expect(saveDraft("home", b)).toBe(false);
  });
  it("without localStorage (strict private mode) it does not fail", () => {
    Reflect.deleteProperty(globalThis, "localStorage");
    expect(readDraft("x")).toBeNull();
    expect(() => deleteDraft("x")).not.toThrow();
  });
  it("recognizes the drafts' keys (storage event)", () => {
    expect(idFromKey("demo-cms:borrador:home")).toBe("home");
    expect(idFromKey("otra-cosa")).toBeNull();
    expect(idFromKey(null)).toBeNull();
  });
});
