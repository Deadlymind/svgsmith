import { expect, it } from "vitest";
import { changedPart, lineOf, startOfLine } from "./text-diff";

it("finds the part that changed", () => {
  expect(changedPart("abcdef", "abXdef")).toEqual({ from: 2, to: 3 });
  expect(changedPart("abc", "abcabc")).toEqual({ from: 3, to: 6 });
  expect(changedPart("aaaa", "aa")).toEqual({ from: 2, to: 2 });
  expect(changedPart("same", "same")).toEqual({ from: 4, to: 4 });
});

it("counts lines", () => {
  expect(lineOf("ab\ncd\nef", 4)).toEqual({ line: 1, column: 1 });
  expect(lineOf("ab\ncd", 0)).toEqual({ line: 0, column: 0 });
  expect(startOfLine("ab\ncd\nef", 3)).toBe(6);
  expect(startOfLine("ab", 9)).toBe(0);
});
