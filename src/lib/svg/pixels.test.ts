import { describe, expect, it } from "vitest";
import { comparePixels } from "./pixels";

const side = 40;
type Paint = (x: number, y: number) => readonly [number, number, number, number];
const clear = [0, 0, 0, 0] as const;
const [black, white] = [[0, 0, 0, 255] as const, [255, 255, 255, 255] as const];
const picture = (paint: Paint) => {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) data.set(paint(x, y), (y * side + x) * 4);
  return data;
};
const compare = (one: Paint, two: Paint) => comparePixels(picture(one), picture(two), side, side);
const within = (x: number, y: number, from: number, to: number) => x >= from && x < to && y >= from && y < to;
/** A square from 10 to 30. What its edge hides of the ground is given in parts of 255. */
const square =
  (edge: number, grey = 0): Paint =>
  (x, y) =>
    within(x, y, 11, 29) ? [grey, grey, grey, 255] : within(x, y, 10, 30) ? [grey, grey, grey, edge] : clear;

describe("comparePixels", () => {
  it("lets the soft edge of a moved line pass", () => {
    expect(compare(square(120), square(120))).toMatchObject({ changed: 0, patch: false, blank: false });
    expect(compare(square(120), square(150))).toMatchObject({ changed: 0, patch: false });
    // Half a pixel further one can see it, but only at the edge.
    const further = compare(square(0), square(255));
    expect(further.patch).toBe(false);
    // Four sides of 20 pixels with their corners counted once.
    expect(further.changed).toBe(76);
  });

  it("notices a small shape that is gone", () => {
    const dot: Paint = (x, y) => (within(x, y, 18, 21) ? black : white);
    expect(compare(dot, () => white)).toMatchObject({ changed: 9, patch: true });
    // One pixel by itself is no shape.
    expect(compare((x, y) => (x === 18 && y === 18 ? black : white), () => white).patch).toBe(false);
  });

  it("notices a colour that is only a little different, if it is a whole patch", () => {
    expect(compare(square(255, 100), square(255, 112)).patch).toBe(true);
    expect(compare(square(255, 100), square(255, 104))).toMatchObject({ changed: 0, patch: false });
  });

  it("does not take invisible colours for a difference", () => {
    expect(compare(() => clear, () => [200, 30, 40, 0])).toMatchObject({ changed: 0, patch: false, blank: true });
  });

  it("knows on which board a drawing can be seen", () => {
    expect(compare(square(255), square(255)).ink).toBe("dark");
    expect(compare(square(255, 250), square(255, 250)).ink).toBe("light");
    expect(compare(square(255, 128), square(255, 128)).ink).toBeNull();
    expect(compare(() => clear, () => clear).ink).toBeNull();
    // Half black and half teal: on the dark board half of it would be gone.
    const teal = [11, 122, 117, 255] as const;
    expect(compare((x) => (x < 20 ? black : teal), (x) => (x < 20 ? black : teal)).ink).toBe("dark");
    expect(compare((x) => (x < 10 ? black : teal), (x) => (x < 10 ? black : teal)).ink).toBeNull();
    // Half black and half white loses as much on the one as on the other.
    const half: Paint = (x) => (x < 20 ? black : white);
    expect(compare(half, half).ink).toBeNull();
  });
});
