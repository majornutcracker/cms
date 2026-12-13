import { describe, expect, it } from "vitest";
import { createMigration } from "./migrate.ts";

describe("migrations", () => {
  const migrate = createMigration({
    version: 3,
    steps: {
      2: (_id, d) => ({ ...d, esquema: 3, b: true }),
      1: (id, d) => ({ ...d, esquema: 2, a: id }),
    },
  });

  it("applies the steps in order", () => {
    expect(migrate("x", { esquema: 1 })).toEqual({
      esquema: 3,
      a: "x",
      b: true,
    });
  });

  it("leaves the current version and unknown ones as they are", () => {
    const current = { esquema: 3 };
    expect(migrate("x", current)).toBe(current);
    const future = { esquema: 9 };
    expect(migrate("x", future)).toBe(future);
    expect(migrate("x", null)).toBeNull();
  });
});
