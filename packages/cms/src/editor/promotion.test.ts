import { describe, expect, it } from "vitest";
import {
  toRequest,
  fromServer,
  fingerprint,
  sameContent,
} from "./promotion.ts";
import type { PromotionState } from "./api.ts";

const ID = "a".repeat(32);
const promotion = {
  activa: true,
  indicador: "debajo" as const,
  automatico: true,
  elementos: [
    { tipo: "imagen" as const, id: ID, alt: "Flyer", ancho: 10, alto: 10 },
    { tipo: "texto" as const, titulo: "Aviso", cuerpo: "Texto" },
  ],
};
const server: PromotionState = {
  publicada: { promocion: promotion, en: "2026-12-02T10:00:00Z", por: "ana" },
  edicion: null,
  imagenes: { [ID]: { tipo: "image/webp", datos: "AAAA" } },
};

describe("promotion in the panel", () => {
  it("an empty side is edited empty", () => {
    expect(fromServer(server, "edicion").elementos).toEqual([]);
  });
  it("bringing the published one gives the same content, even if each load has other keys", () => {
    const a = fromServer(server, "publicada");
    const b = fromServer(server, "publicada");
    expect(sameContent(a, b)).toBe(true);
    b.elementos.reverse();
    expect(sameContent(a, b)).toBe(false);
  });
  it("an empty eyebrow does not count as a change", () => {
    const a = fromServer(server, "publicada");
    const b = fromServer(server, "publicada");
    Object.assign(b.elementos[1], { antetitulo: "" });
    expect(fingerprint(a)).toBe(fingerprint(b));
  });
  it("an image the server already deleted travels again with its data", () => {
    const p = fromServer(server, "publicada");
    expect(toRequest(p, true, new Set([ID])).elementos[0]).toMatchObject({
      id: ID,
    });
    expect(toRequest(p, true, new Set()).elementos[0]).toMatchObject({
      datos: "AAAA",
      formato: "image/webp",
    });
  });
});
