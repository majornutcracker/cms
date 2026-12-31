import { describe, expect, it } from "vitest";
import { modeOf } from "./theme.ts";

describe("the panel's theme", () => {
  it("follows the system only when that is what the person chose", () => {
    expect(modeOf("sistema", true)).toBe("dark");
    expect(modeOf("sistema", false)).toBe("light");
    expect(modeOf("claro", true)).toBe("light");
    expect(modeOf("oscuro", false)).toBe("dark");
  });

  it("prints in light", () => {
    expect(modeOf("oscuro", true, true)).toBe("light");
  });
});
