import { describe, expect, it } from "vitest";
import { setAt, getAt } from "./paths.ts";

const doc = {
  titulo: "Hola",
  secciones: [{ items: [{ texto: "a" }, { texto: "b" }] }, { otra: true }],
};

describe("leer", () => {
  it("lee por ruta con índices de listas", () => {
    expect(getAt(doc, "secciones.0.items.1.texto")).toBe("b");
    expect(getAt(doc, "titulo")).toBe("Hola");
  });
  it("devuelve el documento con la ruta vacía y undefined si no existe", () => {
    expect(getAt(doc, "")).toBe(doc);
    expect(getAt(doc, "secciones.5.items")).toBeUndefined();
    expect(getAt(doc, "titulo.x")).toBeUndefined();
  });
});

describe("escribir", () => {
  it("cambia el campo sin tocar el original y comparte lo demás", () => {
    const nuevo = setAt(doc, "secciones.0.items.1.texto", "c");
    expect(getAt(nuevo, "secciones.0.items.1.texto")).toBe("c");
    expect(getAt(doc, "secciones.0.items.1.texto")).toBe("b");
    // Solo se copia el camino hasta el campo
    expect(nuevo.secciones[1]).toBe(doc.secciones[1]);
    expect(getAt(nuevo, "secciones.0.items.0")).toBe(
      getAt(doc, "secciones.0.items.0"),
    );
    expect(Array.isArray(nuevo.secciones)).toBe(true);
  });
  it("reemplaza una lista entera", () => {
    const nuevo = setAt(doc, "secciones.0.items", [{ texto: "z" }]);
    expect(getAt(nuevo, "secciones.0.items")).toEqual([{ texto: "z" }]);
  });
});
