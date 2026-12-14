import { describe, expect, it } from "vitest";
import { normalizeUrl } from "./actions.ts";

describe("normalizeUrl", () => {
  it("adds https to what looks like a domain", () => {
    expect(normalizeUrl("example.com")).toBe("https://example.com");
    expect(normalizeUrl("example.com/a.b")).toBe("https://example.com/a.b");
    expect(normalizeUrl("http://example.com")).toBe("https://example.com");
    expect(normalizeUrl("https://example.com")).toBe("https://example.com");
  });

  it("leaves the rest as typed", () => {
    for (const v of [
      "/nosotros",
      "a/b.c",
      "example.",
      ".com",
      "a b.com",
      "hola",
    ])
      expect(normalizeUrl(v)).toBe(v);
  });

  it("a long run of dots takes linear time", () => {
    const start = Date.now();
    normalizeUrl("!.".repeat(100_000) + " ");
    expect(Date.now() - start).toBeLessThan(200);
  });
});
