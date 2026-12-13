/** Which versions of a document the site's public API serves, and under which address the CDN keeps them. */
import { describe, expect, it } from "vitest";
import { cacheKey } from "./cache.ts";
import { sqliteD1 } from "./sqlite-d1.test-support.ts";
import { SQL_PUBLIC_DOCUMENT, TABLES } from "./tables.ts";

const NOW = "2026-12-02T10:00:00.000Z";
const TWO_MIN_AGO = "2026-12-02T09:58:00.000Z";

/** Versions 1 to N of «general», published on those dates; the last one is the current one. */
function base(...dates: string[]) {
  const { sqlite } = sqliteD1();
  for (const sql of TABLES) sqlite.exec(sql);
  dates.forEach((f, i) => {
    const row = ["general", i + 1, 3, `{"v":${i + 1}}`, f, "ana"];
    sqlite
      .prepare("INSERT INTO cms_historial VALUES (?, ?, ?, ?, ?, ?)")
      .run(...row);
    sqlite
      .prepare("INSERT OR REPLACE INTO cms_documento VALUES (?, ?, ?, ?, ?, ?)")
      .run(...row);
  });
  return (version: number) =>
    !!sqlite.prepare(SQL_PUBLIC_DOCUMENT).get("general", version, TWO_MIN_AGO);
}

describe("public versions of a document", () => {
  it("only the published one: older ones are not", () => {
    const serves = base(
      "2026-12-01T10:00:00.000Z",
      "2026-12-01T11:00:00.000Z",
      "2026-12-01T12:00:00.000Z",
    );
    expect([1, 2, 3, 4].map(serves)).toEqual([false, false, true, false]);
  });

  it("and those that were a moment ago, even after several publications in a row", () => {
    const serves = base(
      "2026-12-01T10:00:00.000Z",
      "2026-12-01T11:00:00.000Z",
      "2026-12-02T09:59:30.000Z",
      NOW,
    );
    expect([1, 2, 3, 4].map(serves)).toEqual([false, true, true, true]);
  });
});

describe("cache key", () => {
  const S = "2026-12-02T10:00:00.000Z";
  const doc = "https://example.com/api/contenido/general/3";

  it("without made-up parameters", () => {
    const v = "https://example.com/api/contenido/versiones";
    for (const q of ["", "?x=1", "?s=1", `?s=${S}`])
      expect(cacheKey(v + q)).toBe(v);
    expect(cacheKey(`${doc}?x=1`)).toBe(doc);
  });

  it("a document keeps its stamp", () => {
    expect(cacheKey(`${doc}?s=${encodeURIComponent(S)}&x=1`)).toBe(
      `${doc}?s=${S}`,
    );
    expect(cacheKey(`${doc}?s=otra%20cosa`)).toBe(doc);
  });
});
