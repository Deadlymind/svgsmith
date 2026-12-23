import { describe, expect, it } from "vitest";
import { readDrawing } from "./drawing";
import { addAfter, between, gripsOf, marksOf, marksToPaths, moveGrip, nearestGrip, removeGrip, startOf } from "./grips";

const read = (body: string) => {
  const drawing = readDrawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`);
  if (!drawing) throw new Error("Not read");
  return drawing;
};

describe("grips", () => {
  const drawing = read('<path d="M2 2h10v10z"/><g transform="scale(.01)"><path d="M400 400C600 400 800 600 800 800"/></g>');

  it("are found in the coordinates of the drawing", () => {
    expect(gripsOf(drawing)).toHaveLength(7);
    const [start, out, end, into] = gripsOf(drawing, drawing.shapes[1].index).sort((a, b) => a.ref.node - b.ref.node || (a.part === "node" ? -1 : 1));
    expect([start.part, out.part, end.part, into.part]).toEqual(["node", "out", "node", "into"]);
    expect(out.x).toBeCloseTo(6, 9);
    const hit = nearestGrip(gripsOf(drawing), 7.9, 8.1, 0.5);
    expect(hit).toMatchObject({ part: "node", ref: { outline: 0, node: 1 } });
    expect(nearestGrip(gripsOf(drawing), 20, 20, 0.5)).toBeNull();
  });

  it("move with as many decimals as the scale of their shape needs", () => {
    const grip = nearestGrip(gripsOf(drawing), 8, 8, 0.5);
    if (!grip) throw new Error("No grip");
    // Two decimals in the drawing are whole numbers in here. The handle comes along.
    expect(moveGrip(drawing, grip, 9.123, 8, 2)).toContain('<path d="M400 400C600 400 912 600 912 800"/>');
  });

  it("can be removed, down to the whole shape", () => {
    const [first] = gripsOf(drawing);
    const less = removeGrip(drawing, first, 2);
    expect(less.whole).toBe(false);
    expect(less.source).toContain('d="M12 2v10z"');
    const line = read('<path d="M1 1h2"/><path d="M5 5h2"/>');
    const { source, whole } = removeGrip(line, gripsOf(line)[0], 2);
    expect(whole).toBe(true);
    expect(source).not.toContain("M1 1");
    const handle = gripsOf(drawing).find((grip) => grip.part === "out");
    if (!handle) throw new Error("No handle");
    expect(removeGrip(drawing, handle, 2).source).toContain("C400 400 800 600 800 800");
  });

  it("hold a circle at its middle and at its rim", () => {
    const round = read('<circle cx="8" cy="8" r="4"/><ellipse cx="4" cy="4" rx="2" ry="1"/><circle cx="20" cy="20" r=".5"/>');
    expect(gripsOf(round).map(({ part, x, y }) => [part, x, y])).toEqual([["node", 8, 8], ["out", 12, 8], ["node", 4, 4], ["into", 4, 3], ["out", 6, 4], ["node", 20, 20]]);
    const [middle, rim, , top] = gripsOf(round);
    expect(moveGrip(round, middle, 9.126, 8, 2)).toContain('<circle cx="9.13" cy="8" r="4"/>');
    expect(moveGrip(round, rim, 8, 3, 2)).toContain('<circle cx="8" cy="8" r="5"/>');
    expect(moveGrip(round, top, 4, 7, 2)).toContain('<ellipse cx="4" cy="4" rx="2" ry="3"/>');
    expect(moveGrip(round, rim, 8, 8, 2)).toContain('r="0.01"');
    expect(removeGrip(round, middle, 2)).toMatchObject({ whole: true });
    // The rim of a small one is there once the circle is chosen.
    expect(gripsOf(round, round.shapes[2].index)).toHaveLength(2);
  });

  it("can be added halfway", () => {
    expect(addAfter(drawing, gripsOf(drawing)[0], 1)).toContain('d="M2 2 7 2 12 2v10z"');
  });
});

describe("marks", () => {
  it("stand in their places in a drawing that is a hundredth of a unit wide", () => {
    // 0.0041 of 0.02 are 205 of 1000. Three decimals of a unit would have put this point at 200.
    expect(marksToPaths([{ x: 0.0041, y: 0.0092, handles: [] }], { x: 0, y: 0, width: 0.02, height: 0.02 }).points).toBe("M205 460h.001");
  });

  it("become three paths and glide from the nearest old place", () => {
    const now = marksOf(read('<path d="M0 0C0 4 4 4 4 0"/>'));
    expect(now).toHaveLength(2);
    // The box always counts a thousand across: 4 of 20 are 200 of 1000.
    expect(marksToPaths(now, { x: 0, y: 0, width: 20, height: 10 })).toEqual({ points: "M0 0h.001M200 0h.001", tips: "M0 200h.001M200 200h.001", lines: "M0 0L0 200M200 0L200 200" });
    expect(marksToPaths(now, { x: -4, y: -1, width: 10, height: 10 }).points).toBe("M400 100h.001M800 100h.001");
    const before = marksOf(read('<path d="M.4.4L3.6.2"/>'));
    const from = startOf(now, before);
    expect(from[0]).toMatchObject({ x: 0.4, y: 0.4 });
    expect(between(from, now, 0.5)[0].handles[0]).toEqual({ x: 0.2, y: 2.2 });
    expect(between(from, now, 1)).toEqual(now);
  });
});
