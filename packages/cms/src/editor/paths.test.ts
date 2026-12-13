import { describe, expect, it } from "vitest";
import { setAt, getAt } from "./paths.ts";

const doc = {
  titulo: "Hola",
  secciones: [{ items: [{ texto: "a" }, { texto: "b" }] }, { otra: true }],
};

describe("read", () => {
  it("reads by path with list indexes", () => {
    expect(getAt(doc, "secciones.0.items.1.texto")).toBe("b");
    expect(getAt(doc, "titulo")).toBe("Hola");
  });
  it("returns the document for the empty path and undefined if it does not exist", () => {
    expect(getAt(doc, "")).toBe(doc);
    expect(getAt(doc, "secciones.5.items")).toBeUndefined();
    expect(getAt(doc, "titulo.x")).toBeUndefined();
  });
});

describe("write", () => {
  it("changes the field without touching the original and shares the rest", () => {
    const updated = setAt(doc, "secciones.0.items.1.texto", "c");
    expect(getAt(updated, "secciones.0.items.1.texto")).toBe("c");
    expect(getAt(doc, "secciones.0.items.1.texto")).toBe("b");
    // Only the path to the field is copied
    expect(updated.secciones[1]).toBe(doc.secciones[1]);
    expect(getAt(updated, "secciones.0.items.0")).toBe(
      getAt(doc, "secciones.0.items.0"),
    );
    expect(Array.isArray(updated.secciones)).toBe(true);
  });
  it("replaces a whole list", () => {
    const updated = setAt(doc, "secciones.0.items", [{ texto: "z" }]);
    expect(getAt(updated, "secciones.0.items")).toEqual([{ texto: "z" }]);
  });
});
