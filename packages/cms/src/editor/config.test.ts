/** A site declares only what it has; the editor reads everything. */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { resolveConfig, type EditorConfig } from "./config.ts";

const MINIMAL: EditorConfig = {
  brand: { name: "Demo", Logo: () => null },
  storagePrefix: "demo-cms:",
  timeZone: "America/Argentina/Buenos_Aires",
  documents: [
    { id: "seo", name: "SEO", kind: "seo", route: "/" },
    { id: "home", name: "Inicio", kind: "pagina", route: "/" },
  ],
  schemaOf: () => z.object({}),
  migrate: (_id, doc) => doc,
  sections: {
    names: { texto: "Texto", foto: "Foto" },
    jsonSchema: () => ({}),
    gallery: [],
    examples: { texto: { titulo: "Un título" } },
  },
};

describe("the editor's configuration", () => {
  it("fills in what the site does not use", () => {
    const c = resolveConfig(MINIMAL);
    expect(c.homeDocument).toBe("home");
    expect(c.canvasUrl).toBe("/lienzo.html");
    expect(c.sharedInfo.docId).toBe("");
    expect(c.sections.basic).toEqual(["texto"]);
    expect(c.sections.notParts).toContain("ocultos");
    expect(c.copy.timeZoneName).toBe("Buenos Aires");
  });

  it("keeps what the site says, also inside a group", () => {
    const c = resolveConfig({
      ...MINIMAL,
      locale: "pt",
      labels: { fields: { titulo: "Título" }, items: undefined },
      sections: { ...MINIMAL.sections, basic: [], hiddenKeys: ["ancla"] },
      whatsappMessages: { keys: ["ventas"], names: { ventas: "Ventas" } },
    });
    expect(c.locale).toBe("pt");
    expect(c.labels.fields).toEqual({ titulo: "Título" });
    expect(c.labels.items).toEqual({});
    expect(c.sections.basic).toEqual([]);
    expect(c.sections.hiddenKeys).toEqual(["ancla"]);
    expect(c.sections.whatsappButton).toMatchObject({ mensaje: "ventas" });
  });
});
