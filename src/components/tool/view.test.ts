import { describe, expect, it } from "vitest";
import { digitsAt, FIT, fitZoom, gridStep, within, zoomAt } from "./view";

const room = { width: 800, height: 600 };
const icon = { width: 24, height: 24 };

describe("view", () => {
  it("fits a drawing into the room and leaves a rim", () => {
    expect(fitZoom(room, icon) * 24).toBe(600 - 72);
    expect(fitZoom({ width: 320, height: 200 }, { width: 3200, height: 100 }) * 3200).toBe(320 - 32);
  });

  it("keeps the place under the pointer where it is", () => {
    const fit = fitZoom(room, icon);
    const next = zoomAt(FIT, room, icon, 2, 100, -50);
    expect(next.zoom).toBeCloseTo(fit * 2);
    // What was 100 pixels right of the middle is still there: 100 = x + 2 × 100.
    expect([next.x, next.y]).toEqual([-100, 50]);
    const back = zoomAt(next, room, icon, 0.5, 100, -50);
    expect(back.zoom).toBeCloseTo(fit);
    expect(back.x).toBeCloseTo(0);
  });

  it("neither zooms nor pushes a drawing out of reach", () => {
    let view = FIT;
    for (let i = 0; i < 60; i += 1) view = zoomAt(view, room, icon, 2, 0, 0);
    expect((view.zoom ?? 0) * 24).toBeLessThanOrEqual(60_000);
    for (let i = 0; i < 60; i += 1) view = zoomAt(view, room, icon, 0.5, 0, 0);
    expect(view.zoom).toBeGreaterThan(0);
    const far = within({ zoom: 1, x: 5000, y: -5000 }, room, icon);
    expect([far.x, far.y]).toEqual([364, -264]);
  });

  it("draws lines in steps of ten", () => {
    expect(gridStep(17)).toBe(1);
    expect(gridStep(2)).toBe(10);
    expect(gridStep(80)).toBeCloseTo(0.1);
  });

  it("writes as many decimals as a pixel is worth", () => {
    expect([1 / 17, 0.5, 1, 3, 1 / 400].map(digitsAt)).toEqual([2, 1, 0, 0, 3]);
    // A drawing that is 0.0024 units wide, on a board of 600 pixels: a pixel is 0.000004 units.
    expect(digitsAt(0.0024 / 600)).toBe(6);
  });
});
