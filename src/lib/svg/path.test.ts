import { describe, expect, it } from "vitest";
import { arcToCubics, decimalsOf, isSmooth, moveHandle, moveNode, outlines, parsePath, printPath, removeNode, splitAfter, toCubics, longhand } from "./path";

const again = (d: string) => printPath(parsePath(d).segments, 4);

describe("path data", () => {
  it.each([
    "M4 4h16v16H4z",
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z",
    "m1.5.5.5.5-1-1zM3 3 6 6 9 3Z",
    "M10,10 C 20,20 40,20 50,10 S 80,0 90,10 q5 5 10 0t10 0",
    " M0 0\n L 10 10  ",
    "M1e1-2.5E-1L.5.5",
    "m0 0l3 4zl5 5m1 1h2",
    "M0 0a1 1 0 01.5.5a1,1,0,1,1-1,0",
  ])("comes out exactly as it went in: %s", (d) => {
    expect(again(d)).toBe(d);
  });

  it("reads relative commands, flags without blanks and smooth curves", () => {
    const { segments, ok } = parsePath("m10 10 5 0c0 5 5 5 5 10s5 5 5 10a2 3 30 01-4 4");
    expect(ok).toBe(true);
    expect(segments.map(({ kind, x, y }) => [kind, x, y])).toEqual([["M", 10, 10], ["L", 15, 10], ["C", 20, 20], ["C", 25, 30], ["A", 21, 34]]);
    // The first control point of the s mirrors the second one of the c.
    expect([segments[3].x1, segments[3].y1]).toEqual([20, 25]);
    expect([segments[4].large, segments[4].sweep, segments[4].rotation]).toEqual([false, true, 30]);
  });

  it("stops at the first mistake, as a browser does", () => {
    expect(parsePath("M0 0L10 10L20").segments).toHaveLength(2);
    expect(parsePath("M0 0L10 10L20").ok).toBe(false);
    expect(parsePath("L1 1").segments).toHaveLength(0);
    expect(parsePath("").ok).toBe(false);
  });

  it("counts the decimals that are in use", () => {
    expect(decimalsOf("M1.25 3l.5-7.125")).toBe(3);
    expect(decimalsOf("M1 3")).toBe(0);
  });
});

describe("points", () => {
  it("finds the start and the end of a closed outline as one point", () => {
    const [outline] = outlines(parsePath("M0 0C1 1 2 2 3 0S5 5 0 0Z").segments);
    expect(outline.closed).toBe(true);
    expect(outline.nodes).toHaveLength(2);
    expect(outline.nodes[0].ends).toEqual([0, 2]);
    expect(outline.nodes[0].into).toMatchObject({ x: 5, y: 5 });
    expect(outline.nodes[0].out).toMatchObject({ x: 1, y: 1 });
  });

  it("keeps outlines apart, also after a z without a new moveto", () => {
    const found = outlines(parsePath("M0 0h4v4zm10 10h2v2l5 5zl1 1").segments);
    expect(found.map((one) => [one.nodes.length, one.closed])).toEqual([[3, true], [4, true], [2, false]]);
  });
});

describe("editing", () => {
  const { segments } = parsePath("M2 2h10v10H2z m20 0 c0 5 5 5 5 10 l3 3");

  it("changes the numbers of one point and nothing else", () => {
    // The point (12, 2) ends the h and starts the v.
    expect(printPath(moveNode(segments, { outline: 0, node: 1 }, 14, 3), 2)).toBe("M2 2l12 1-2 9H2z m20 0 c0 5 5 5 5 10 l3 3");
  });

  it("moves a corner that the z closes, together with what follows it", () => {
    const moved = moveNode(segments, { outline: 0, node: 0 }, 1, 1);
    const read = parsePath(printPath(moved, 3)).segments;
    expect([read[0].x, read[0].y]).toEqual([1, 1]);
    // The second outline stays where it was, although its moveto was written from the first corner.
    expect([read[5].x, read[5].y]).toEqual([22, 2]);
    expect([read[7].x, read[7].y]).toEqual([30, 15]);
  });

  it("takes the handles of a point along", () => {
    const curve = parsePath("M0 0C0 5 5 10 10 10S20 15 20 20").segments;
    const moved = outlines(moveNode(curve, { outline: 0, node: 1 }, 12, 11))[0].nodes[1];
    expect(moved.into).toMatchObject({ x: 7, y: 11 });
    expect(moved.out).toMatchObject({ x: 17, y: 11 });
  });

  it("keeps a smooth point smooth and breaks it only when asked to", () => {
    const curve = parsePath("M0 0C0 5 5 10 10 10S20 15 20 20").segments;
    const turned = outlines(moveHandle(curve, { outline: 0, node: 1 }, "into", 10, 5))[0].nodes[1];
    expect(isSmooth(turned)).toBe(true);
    expect(turned.out).toMatchObject({ x: 10, y: 15 });
    const broken = moveHandle(curve, { outline: 0, node: 1 }, "into", 10, 5, true);
    expect(outlines(broken)[0].nodes[1].out).toMatchObject({ x: 15, y: 10 });
    // An s takes its first control point from the curve before, so it has to become a c.
    expect(printPath(broken, 2)).toBe("M0 0C0 5 10 5 10 10 15 10 20 15 20 20");
  });

  it("never lets two numbers run together", () => {
    const { segments: tight } = parsePath("m1.5.5.5.5.5.5");
    const out = printPath(moveNode(tight, { outline: 0, node: 1 }, 3, 1), 2);
    expect(parsePath(out).segments.map(({ x, y }) => [x, y])).toEqual([[1.5, 0.5], [3, 1], [2.5, 1.5]]);
  });

  it("removes points and joins the neighbours", () => {
    const square = parsePath("M0 0h10v10H0z").segments;
    expect(again(printPath(removeNode(square, { outline: 0, node: 1 }) ?? [], 2))).toBe("M0 0 10 10H0z");
    expect(outlines(removeNode(square, { outline: 0, node: 0 }) ?? [])[0].nodes.map(({ x, y }) => [x, y])).toEqual([[10, 0], [10, 10], [0, 10]]);
    expect(outlines(removeNode(square, { outline: 0, node: 3 }) ?? [])[0].nodes.map(({ x, y }) => [x, y])).toEqual([[0, 0], [10, 0], [10, 10]]);
    const curve = parsePath("M0 0C0 5 5 10 10 10S20 15 20 20").segments;
    expect(printPath(removeNode(curve, { outline: 0, node: 1 }) ?? [], 2)).toBe("M0 0C0 5 20 15 20 20");
    expect(printPath(removeNode(curve, { outline: 0, node: 2 }) ?? [], 2)).toBe("M0 0C0 5 5 10 10 10");
  });

  it("removes the last points of an outline together with it", () => {
    const two = parsePath("M0 0L5 5M9 9h1v1z").segments;
    expect(printPath(removeNode(two, { outline: 0, node: 1 }) ?? [], 2)).toBe("M9 9h1v1z");
    expect(removeNode(parsePath("M0 0L5 5").segments, { outline: 0, node: 0 })).toBeNull();
  });

  it("adds points without changing the outline", () => {
    const curve = parsePath("M0 0C0 8 8 8 8 0Q12 0 12 4A4 4 0 0 1 8 8z").segments;
    let next = splitAfter(curve, { outline: 0, node: 0 });
    expect(outlines(next)[0].nodes[1]).toMatchObject({ x: 4, y: 6 });
    next = splitAfter(next, { outline: 0, node: 2 });
    expect(outlines(next)[0].nodes[3]).toMatchObject({ x: 11, y: 1 });
    next = splitAfter(next, { outline: 0, node: 4 });
    const half = outlines(next)[0].nodes[5];
    expect(Math.hypot(half.x - 8, half.y - 4)).toBeCloseTo(4, 2);
    // The straight way back that only the z draws.
    next = splitAfter(next, { outline: 0, node: 6 });
    expect(outlines(next)[0].nodes[7]).toMatchObject({ x: 4, y: 4 });
  });
});

describe("smooth curves", () => {
  it("are written out with the control point they take from the curve before", () => {
    // By hand: the first curve ends at (-3.27, 2.001) with its handle at (-2.012, 1.513), so the next one starts with (-1.258, 0.488).
    const d = longhand("M0 0c-.922.846-2.012 1.513-3.27 2.001s-2.614.732-4.068.732");
    expect(d).not.toMatch(/s/i);
    const [, , second] = parsePath(d).segments;
    expect([second.x1 + 3.27, second.y1 - 2.001].map((value) => Number(value.toFixed(6)))).toEqual([-1.258, 0.488]);
    expect([second.x, second.y].map((value) => Number(value.toFixed(6)))).toEqual([-7.338, 2.733]);
    // Nothing to take over: the point stands at the end itself.
    expect(parsePath(longhand("M1 2h3s1 1 2 0")).segments[2]).toMatchObject({ x1: 4, y1: 2, x: 6, y: 2 });
    expect(longhand("M1 2h3")).toBe("M1 2h3");
  });
});

describe("arcs", () => {
  it("become curves that stay on the circle", () => {
    const [start, arc] = parsePath("M0 5A5 5 0 1 1 5 10").segments;
    const parts = arcToCubics(start, arc);
    expect(parts).toHaveLength(3);
    for (const [, , end] of parts) expect(Math.hypot(end.x - 5, end.y - 5)).toBeCloseTo(5, 6);
    expect(parts[2][2]).toEqual({ x: 5, y: 10 });
  });

  it("grow when their radius cannot reach the end", () => {
    const [start, arc] = parsePath("M0 0A1 1 0 0 1 10 0").segments;
    const parts = arcToCubics(start, arc);
    expect(parts[0][2].x).toBeCloseTo(5, 6);
    expect(Math.abs(parts[0][2].y)).toBeCloseTo(5, 6);
  });

  it("stay arcs when they get a point", () => {
    // Over the top of a circle around (5, 0), and then a long way round one around (0, 0): 270 degrees make three arcs of 90.
    expect(printPath(splitAfter(parsePath("M0 0A5 5 0 0 1 10 0").segments, { outline: 0, node: 0 }), 2)).toBe("M0 0A5 5 0 0 1 5-5 5 5 0 0 1 10 0");
    expect(printPath(splitAfter(parsePath("M5 0A5 5 0 1 1 0-5").segments, { outline: 0, node: 0 }), 2)).toBe("M5 0A5 5 0 0 1 0 5 5 5 0 0 1-5 0 5 5 0 0 1 0-5");
    expect(printPath(splitAfter(parsePath("M0 0A0 5 0 0 1 10 0").segments, { outline: 0, node: 0 }), 2)).toBe("M0 0 5 0 10 0");
  });

  it("turns every command into lines and curves", () => {
    expect(toCubics(parsePath("M0 0H5Q5 5 0 5A1 1 0 0 1 0 0z").segments).map((one) => one.kind).join("")).toMatch(/^MLCC+Z$/);
  });
});
