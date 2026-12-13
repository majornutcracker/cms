import { describe, expect, it } from "vitest";
import {
  toRequest,
  fromServer,
  fingerprint,
  sameContent,
} from "./promotion.ts";
import type { PromotionState } from "./api.ts";

const ID = "a".repeat(32);
const promocion = {
  activa: true,
  indicador: "debajo" as const,
  automatico: true,
  elementos: [
    { tipo: "imagen" as const, id: ID, alt: "Flyer", ancho: 10, alto: 10 },
    { tipo: "texto" as const, titulo: "Aviso", cuerpo: "Texto" },
  ],
};
const servidor: PromotionState = {
  publicada: { promocion, en: "2026-12-02T10:00:00Z", por: "ana" },
  edicion: null,
  imagenes: { [ID]: { tipo: "image/webp", datos: "AAAA" } },
};

describe("avisos en el panel", () => {
  it("un lado sin nada se edita vacío", () => {
    expect(fromServer(servidor, "edicion").elementos).toEqual([]);
  });
  it("traer lo publicado da el mismo contenido, aunque cada carga tenga otras claves", () => {
    const a = fromServer(servidor, "publicada");
    const b = fromServer(servidor, "publicada");
    expect(sameContent(a, b)).toBe(true);
    b.elementos.reverse();
    expect(sameContent(a, b)).toBe(false);
  });
  it("un antetítulo vacío no cuenta como cambio", () => {
    const a = fromServer(servidor, "publicada");
    const b = fromServer(servidor, "publicada");
    Object.assign(b.elementos[1], { antetitulo: "" });
    expect(fingerprint(a)).toBe(fingerprint(b));
  });
  it("una imagen que el servidor ya borró viaja otra vez con sus datos", () => {
    const p = fromServer(servidor, "publicada");
    expect(toRequest(p, true, new Set([ID])).elementos[0]).toMatchObject({
      id: ID,
    });
    expect(toRequest(p, true, new Set()).elementos[0]).toMatchObject({
      datos: "AAAA",
      formato: "image/webp",
    });
  });
});
