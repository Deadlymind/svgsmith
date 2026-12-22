import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { amount, changeText, percentSaved, sizeText } from "./format";

afterEach(() => setDictionary("en", {}));

describe("figures", () => {
  it("say how much a file weighs", () => {
    expect([0, 999, 1000, 3445, 10_293, 999_999, 12_000_000].map(sizeText)).toEqual(["0 B", "999 B", "1 KB", "3.4 KB", "10 KB", "1,000 KB", "12 MB"]);
  });

  it("say how much is gone, and never everything", () => {
    expect(changeText(10_293, 3445)).toBe("−67%");
    expect(changeText(1000, 1025)).toBe("+2.5%");
    expect(changeText(1000, 1000)).toBe("0%");
    expect(changeText(100_000, 40)).toBe("−99.9%");
    expect(changeText(1000, 2)).toBe("−99.8%");
    expect(changeText(0, 10)).toBe("0%");
    expect(percentSaved(10_293, 3445)).toBe(66.5);
  });

  it("follow the language but keep the digits of the code", () => {
    setDictionary("de", {});
    expect(amount(10_293)).toBe("10.293");
    expect(sizeText(3445)).toBe("3,4 KB");
    setDictionary("ar", {});
    expect(amount(3445)).toMatch(/^3.445$/);
  });
});
