import { describe, expect, it } from "vitest";
import { finerBy, num } from "./parse";

describe("numbers in a drawing", () => {
  it("keep more decimals when the whole drawing is smaller than one unit", () => {
    expect([finerBy(24, 24), finerBy(1, 0.2), finerBy(0.5), finerBy(0.024, 0.01), finerBy(0.0024)]).toEqual([0, 0, 1, 2, 3]);
    // Nothing at all has no size to go by.
    expect(finerBy(0)).toBe(0);
    // Four decimals of a drawing 0.024 wide are half a percent of it.
    expect(num(0.00415, 4)).toBe("0.0042");
    expect(num(0.00415, 4 + finerBy(0.024))).toBe("0.00415");
  });
});
