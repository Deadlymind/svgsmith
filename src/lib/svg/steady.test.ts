import { optimize } from "svgo";
import { describe, expect, it } from "vitest";
import { apply, type Matrix } from "./matrix";
import { run } from "./optimize";
import { arcToCubics, parsePath, turned } from "./path";
import { DEFAULT_SETTINGS } from "./plugins";
import { rounded, steady } from "./steady";

/** How far an arc rises over the line between its ends: the radius less the distance of the centre from that line. */
const rise = (radius: number, chord: number) => (radius <= chord / 2 ? chord / 2 : radius - Math.sqrt(radius ** 2 - (chord / 2) ** 2));

describe("steady", () => {
  it("puts a half circle back over the middle of its ends", () => {
    // A ring of 8.1057 around 16.0003, 15.6807. Between ends that are 16.21 apart the rounded radius of 8.106 rises by 7.98 only.
    const ring = "M16.0003 23.7864C20.477 23.7864 24.106 20.1574 24.106 15.6807C24.106 11.2041 20.477 7.57501 16.0003 7.57501C11.5236 7.57501 7.89459 11.2041 7.89459 15.6807C7.89459 20.1574 11.5236 23.7864 16.0003 23.7864Z";
    expect(rise(8.106, 16.21)).toBeCloseTo(7.979, 3);
    const d = steady(ring, "M16 23.786a8.106 8.106 0 1 0 0-16.21 8.106 8.106 0 0 0 0 16.21", 3) ?? "";
    const radii = parsePath(d).segments.filter(({ kind }) => kind === "A").map(({ rx }) => rx);
    expect(radii).toHaveLength(2);
    for (const radius of radii) expect(Math.abs(rise(radius, 16.21) - 8.1057)).toBeLessThan(0.002);
    // A short arc does not hang on the last digit and stays as it is.
    expect(steady("M0 0a5 5 0 0 1 3 1.0001", "M0 0a5 5 0 0 1 3 1", 3)).toBe("M0 0a5 5 0 0 1 3 1");
  });

  it("closes an outline that rounding has left open by its last digit", () => {
    const d = steady("M1.0004 1.0004C4.0004 2.0004 5.0004 6.0004 1.0004 1.0004Z", "M1 1c3 1 4 5 .001-.001Z", 3) ?? "";
    const [start, curve] = parsePath(d).segments;
    expect([curve.x, curve.y]).toEqual([start.x, start.y]);
    // One that was open before is left alone.
    expect(steady("M1 1c3 1 4 5 .001-.001Z", "M1 1c3 1 4 5 .001-.001z", 3)).toBe("M1 1c3 1 4 5 .001-.001z");
  });

  it("notices when an outline is gone, moved or turned inside out", () => {
    const two = "M0 0h9v9H0zM20 0h9v9h-9z";
    expect(steady(two, "M0 0h9v9H0z", 3)).toBeNull();
    expect(steady(two, "M0 0h9v9H0zm20 1h9v9h-9z", 3)).toBeNull();
    expect(steady(two, "M0 0h9v9H0zm20 0v9h9V0z", 3)).toBeNull();
    expect(steady(two, "M0 0h9v9H0zm20 0h9v9h-9z", 3)).toBe("M0 0h9v9H0zm20 0h9v9h-9z");
    expect(rounded("M0.12345 0.98765 L 7.11111 9.00001", 2)).toBe("M.12 .99 7.11 9");
  });
});

describe("arcs that are mirrored along a diagonal", () => {
  // (0,10) to (10,0) around (10,10). With x and y exchanged the pen runs the other way round.
  const quarter = "M0 10A10 10 0 0 1 10 0";
  const swap: Matrix = [0, 1, 1, 0, 0, 0];

  it("bend to the same side as before", () => {
    expect(parsePath(turned(quarter, swap, 4) ?? "").segments[1]).toMatchObject({ x: 0, y: 10, sweep: false });
    const { output } = run(optimize, `<svg xmlns="http://www.w3.org/2000/svg"><g transform="matrix(0 1 1 0 0 0)"><path d="${quarter}V0z"/></g></svg>`, DEFAULT_SETTINGS);
    const [start, arc] = parsePath(/ d="([^"]+)"/.exec(output)?.[1] ?? "").segments;
    const [, , middle] = arcToCubics(start, { ...arc, rx: arc.rx, ry: arc.ry })[0];
    expect(arc.sweep).toBe(false);
    expect([middle.x, middle.y]).toEqual([0, 10]);
  });

  it("keep the direction of an ellipse", () => {
    const m: Matrix = [0, -1, -1, 0, 32, 32];
    const d = "M4 4A9 5 20 0 1 16 10";
    const [from, arc] = parsePath(d).segments;
    const [to, other] = parsePath(turned(d, m, 8) ?? "").segments;
    arcToCubics(from, arc).forEach((curve, index) => curve.forEach((point, at) => {
      const [moved, there] = [apply(m, point.x, point.y), arcToCubics(to, other)[index][at]];
      expect(there.x).toBeCloseTo(moved.x, 5);
      expect(there.y).toBeCloseTo(moved.y, 5);
    }));
    expect(turned(d, [2, 0, 0, 1, 0, 0], 4)).toBeNull();
  });
});
