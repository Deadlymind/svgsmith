import { readFileSync } from "node:fs";
import { optimize } from "svgo";
import { describe, expect, it } from "vitest";
import { type Drawing, readDrawing } from "./drawing";
import { run } from "./optimize";
import { counterpart, outlineOf } from "./pick";
import { DEFAULT_SETTINGS } from "./plugins";

const read = (source: string): Drawing => {
  const drawing = readDrawing(source);
  if (!drawing) throw new Error("Not read");
  return drawing;
};
const wrap = (body: string) => read(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`);

describe("counterpart", () => {
  it("finds a shape again that was turned into a path and rounded", () => {
    const before = wrap('<rect x="10.04" y="10" width="30" height="20"/><rect x="60" y="60" width="30" height="20"/>');
    const after = wrap('<path d="M60 60h30v20H60z"/><path d="M10 10h30v20H10z"/>');
    expect(counterpart(before.shapes[0], after)?.index).toBe(after.shapes[1].index);
    expect(counterpart(before.shapes[1], after)?.index).toBe(after.shapes[0].index);
  });

  it("finds it inside a path it was joined with, and nothing where it is gone", () => {
    const before = wrap('<path d="M10 10h30v20H10z"/><path d="M80 80h9v9z"/>');
    const after = wrap('<path d="M60 60h30v20H60zM10 10h30v20H10z"/>');
    expect(counterpart(before.shapes[0], after)?.index).toBe(after.shapes[0].index);
    expect(counterpart(before.shapes[1], after)).toBeNull();
  });

  it("knows every shape of the rhinoceros in its optimised file", () => {
    const source = readFileSync("public/samples/rhinoceros.svg", "utf8");
    const before = read(source);
    const after = read(run(optimize as never, source, { ...DEFAULT_SETTINGS, precision: 2 }).output);
    const found = before.shapes.map((shape) => counterpart(shape, after));
    expect(found.every(Boolean)).toBe(true);
  });
});

it("draws an outline in the coordinates of the drawing", () => {
  const { shapes } = wrap('<g transform="translate(5 5)"><path d="M0 0H10V10Z"/></g>');
  expect(outlineOf(shapes[0])).toBe("M5 5L15 5L15 15Z");
});
