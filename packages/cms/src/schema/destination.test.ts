import { describe, expect, it } from "vitest";
import { destination, line } from "./fields.ts";
import { LINK_DESTINATION } from "./text.ts";

const to = destination({ whatsappMessages: ["general"], contacts: [] });

describe("destinations", () => {
  it("a page of the site, never another site through //", () => {
    expect(to.safeParse("/").success).toBe(true);
    expect(to.safeParse("/nosotros#equipo").success).toBe(true);
    for (const d of ["//evil.example", "//3627733732", "///x"])
      expect(to.safeParse(d).success).toBe(false);
    expect(LINK_DESTINATION.test("/a")).toBe(true);
    expect(LINK_DESTINATION.test("//evil.example")).toBe(false);
  });

  it("a huge destination is rejected before the pattern runs", () => {
    const start = Date.now();
    expect(to.safeParse(`https://a${"a".repeat(200_000)}`).success).toBe(false);
    expect(Date.now() - start).toBeLessThan(200);
  });
});

describe("text", () => {
  it("a huge text is rejected before it is scanned", () => {
    const start = Date.now();
    expect(line(80).safeParse("**".repeat(100_000)).success).toBe(false);
    expect(Date.now() - start).toBeLessThan(200);
  });
});
