import { describe, expect, it } from "vitest";
import {
  imageDestination,
  markdownBlocks,
  markdownImages,
  type MarkdownInline,
} from "./markdown.ts";

const t = (text: string): MarkdownInline => ({ kind: "text", text });
const p = (...children: MarkdownInline[]) => ({ kind: "paragraph", children });
const ID = "a".repeat(32);

describe("body of an entry", () => {
  it("every format", () => {
    expect(
      markdownBlocks(
        [
          "## Un título",
          "#### Otro",
          "Un **texto *muy* fuerte** y [un enlace](/nosotros).",
          "1. Uno\n2. Dos\n   - Dentro",
          "> Una cita",
          "---",
        ].join("\n\n"),
      ),
    ).toEqual([
      { kind: "heading", level: 2, children: [t("Un título")] },
      { kind: "heading", level: 3, children: [t("Otro")] },
      p(
        t("Un "),
        {
          kind: "strong",
          children: [
            t("texto "),
            { kind: "emphasis", children: [t("muy")] },
            t(" fuerte"),
          ],
        },
        t(" y "),
        { kind: "link", href: "/nosotros", children: [t("un enlace")] },
        t("."),
      ),
      {
        kind: "list",
        ordered: true,
        items: [
          { children: [t("Uno")] },
          {
            children: [t("Dos")],
            list: {
              kind: "list",
              ordered: false,
              items: [{ children: [t("Dentro")] }],
            },
          },
        ],
      },
      { kind: "quote", blocks: [p(t("Una cita"))] },
      { kind: "divider" },
    ]);
  });

  it("the title of the page is the entry's: no level 1", () => {
    expect(markdownBlocks("# Grande")).toMatchObject([{ level: 2 }]);
  });

  it("HTML and code stay as text", () => {
    expect(markdownBlocks('<script>alert("x")</script>')).toEqual([
      p(t('<script>alert("x")</script>')),
    ]);
    expect(markdownBlocks("Un <b onclick=x>texto</b>")).toEqual([
      p(t("Un "), t("<b onclick=x>"), t("texto"), t("</b>")),
    ]);
    expect(markdownBlocks("```\ncódigo\n```")).toEqual([p(t("código"))]);
  });

  it("a link to a disallowed destination is its text", () => {
    for (const to of [
      "javascript:alert(1)",
      "JaVaScRiPt&#58;alert(1)",
      "data:text/html,x",
      "http://example.com",
      "//example.com",
      "/\\example.com",
    ])
      expect(JSON.stringify(markdownBlocks(`[aquí](${to})`))).not.toContain(
        "href",
      );
  });
});

describe("images", () => {
  const image = `![Una foto](${imageDestination(ID, 1200, 800)} "Al pie")`;

  it("are blocks of their own, with their size", () => {
    const block = {
      kind: "image",
      id: ID,
      alt: "Una foto",
      width: 1200,
      height: 800,
      caption: "Al pie",
    };
    expect(markdownBlocks(image)).toEqual([block]);
    expect(markdownBlocks(`Antes ${image} después`)).toEqual([
      p(t("Antes ")),
      block,
      p(t(" después")),
    ]);
  });

  it("only uploaded ones: any other gives its alternative text", () => {
    expect(markdownBlocks("![Un píxel](https://example.com/x.png)")).toEqual([
      p(t("Un píxel")),
    ]);
  });

  it("the ones a body uses, once each", () => {
    expect(markdownImages(`${image}\n\n> ${image}\n\nTexto`)).toEqual([ID]);
  });
});
