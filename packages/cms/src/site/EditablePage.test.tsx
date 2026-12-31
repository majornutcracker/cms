import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditingContext, type EditingHooks } from "./context.ts";
import { E } from "./Editable.tsx";
import { EditablePage, publishedSection } from "./EditablePage.tsx";
import type { Section } from "./types.ts";

type Text = Section & { titulo?: string; items?: object[]; foto?: object };

const text = (id: string, more: Partial<Text> = {}): Text => ({
  id,
  tipo: "texto",
  visible: true,
  titulo: id,
  ...more,
});

const SECTIONS = [
  text("uno"),
  text("dos", { visible: false }),
  text("tres", { ocultos: ["titulo"] }),
];

const page = (sections: Text[]) => (
  <EditablePage docId="home" sections={sections}>
    {(s) => (
      <p>
        <E c="titulo">{s.titulo ?? "-"}</E>
      </p>
    )}
  </EditablePage>
);

const box = (name: string) => (props: Record<string, unknown>) =>
  h(
    name,
    { "data-at": `${props.docId}|${props.index ?? props.path ?? ""}` },
    props.children as ReactNode,
  );
const editing = {
  Wrapper: box("section"),
  Text: box("i"),
  Empty: box("aside"),
  Region: box("div"),
} as unknown as EditingHooks;
const inCanvas = (node: ReactNode) =>
  html(
    <EditingContext.Provider value={editing}>{node}</EditingContext.Provider>,
  );

describe("EditablePage", () => {
  it("on the site, the visible sections without their hidden parts and nothing else", () => {
    expect(html(page(SECTIONS))).toBe("<p>uno</p><p>-</p>");
    expect(html(page([]))).toBe("");
  });

  it("in the canvas, all of them, with the path of each text", () => {
    const painted = inCanvas(page(SECTIONS));
    expect(painted.match(/<section/g)).toHaveLength(3);
    expect(painted).toContain(
      '<section data-at="home|1"><p><i data-at="home|secciones.1.titulo">dos</i></p></section>',
    );
    // A hidden part is still there to edit it
    expect(painted).toContain(">tres</i>");
  });

  it("an empty page offers to add a section, only in the canvas", () => {
    expect(inCanvas(page([]))).toBe('<aside data-at="home|"></aside>');
  });
});

describe("publishedSection", () => {
  it("removes hidden parts and elements at any depth, without changing the document", () => {
    const s = text("a", {
      ocultos: ["titulo", "foto.alt", "boton.texto"],
      foto: { id: "x", alt: "y" },
      items: [
        { t: 1 },
        { t: 2, visible: false },
        { t: 3, sub: [{ visible: false }, { n: 1 }] },
      ],
    });
    const before = structuredClone(s);
    expect(publishedSection(s)).toEqual({
      id: "a",
      tipo: "texto",
      visible: true,
      ocultos: ["titulo", "foto.alt", "boton.texto"],
      foto: { id: "x" },
      items: [{ t: 1 }, { t: 3, sub: [{ n: 1 }] }],
    });
    expect(s).toEqual(before);
  });

  it("a hidden part never reaches Object.prototype", () => {
    const { toString, toLocaleString } = Object.prototype;
    const s = text("a", {
      ocultos: [
        "__proto__.toLocaleString",
        "constructor.prototype.toString",
        "foto.__proto__.toString",
        "no.existe",
      ],
      foto: { id: "x" },
    });
    expect(publishedSection(s)).toEqual(s);
    expect(Object.prototype.toString).toBe(toString);
    expect(Object.prototype.toLocaleString).toBe(toLocaleString);
  });
});
