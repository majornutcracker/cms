import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteDraft, saveDraft, idFromKey, readDraft } from "./drafts.ts";
import "./fixtures/config.ts";

/** localStorage de prueba (vitest corre en Node) */
function almacen(lleno = false) {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (lleno) throw new Error("QuotaExceededError");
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

describe("borradores en el navegador", () => {
  beforeEach(() => {
    Object.assign(globalThis, { localStorage: almacen() });
  });
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("guarda, lee y borra un borrador por documento", () => {
    expect(saveDraft("home", b)).toBe(true);
    expect(readDraft("home")).toEqual(b);
    expect(readDraft("about")).toBeNull();
    deleteDraft("home");
    expect(readDraft("home")).toBeNull();
  });
  it("si el navegador no deja guardar, lo dice sin romper", () => {
    Object.assign(globalThis, { localStorage: almacen(true) });
    expect(saveDraft("home", b)).toBe(false);
  });
  it("sin localStorage (modo privado estricto) no falla", () => {
    Reflect.deleteProperty(globalThis, "localStorage");
    expect(readDraft("x")).toBeNull();
    expect(() => deleteDraft("x")).not.toThrow();
  });
  it("reconoce las claves de borradores (evento storage)", () => {
    expect(idFromKey("demo-cms:borrador:home")).toBe("home");
    expect(idFromKey("otra-cosa")).toBeNull();
    expect(idFromKey(null)).toBeNull();
  });
});
