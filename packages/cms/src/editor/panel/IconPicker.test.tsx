import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { configureEditor } from "../config.ts";
import { IconPicker } from "./IconPicker.tsx";

configureEditor({
  brand: { name: "Demo", Logo: () => null },
  storagePrefix: "demo-cms:",
  timeZone: "UTC",
  documents: [{ id: "home", name: "Inicio", kind: "pagina", route: "/" }],
  schemaOf: () => z.object({}),
  migrate: (_id, doc) => doc,
  sections: { names: {}, jsonSchema: () => ({}), gallery: [] },
  icons: {
    files: { clock: "/clock.svg" },
    catalog: [{ key: "clock", name: "Reloj", group: "Tiempo" }],
    fromSite: (key) => key,
  },
});

describe("the icon picker", () => {
  it("shows the drawing of the chosen icon with its name", () => {
    const out = html(
      <IconPicker value="clock" change={() => {}} label="Ícono" />,
    );
    expect(out).toContain("/clock.svg");
    expect(out).toContain("Reloj");
  });
});
