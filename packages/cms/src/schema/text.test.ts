import { describe, expect, it } from "vitest";
import { inline, plainText } from "./text.ts";

/** Runs `f` and says whether it took less than `ms`. */
const fast = (f: () => unknown, ms = 200) => {
  const start = Date.now();
  f();
  return Date.now() - start < ms;
};

describe("links in a text", () => {
  it("a link keeps its text and destination", () => {
    expect(inline("Ver [la oferta](/precios) hoy")).toEqual([
      { kind: "text", text: "Ver " },
      { kind: "link", text: "la oferta", href: "/precios" },
      { kind: "text", text: " hoy" },
    ]);
    expect(plainText("Ver [la oferta](/precios) **hoy**")).toBe(
      "Ver la oferta hoy",
    );
  });

  it("long runs of brackets take linear time", () => {
    for (const evil of ["[".repeat(50_000), "[(](".repeat(20_000)]) {
      expect(fast(() => inline(evil))).toBe(true);
      expect(fast(() => plainText(evil))).toBe(true);
    }
  });
});
