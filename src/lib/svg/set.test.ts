import { optimize } from "svgo";
import { describe, expect, it } from "vitest";
import { boundsOf, readDrawing } from "./drawing";
import { SMITHY } from "./icon-set";
import { run } from "./optimize";
import { DEFAULT_SETTINGS } from "./plugins";
import { checkSet, matchFile, type SetFile, TRAITS } from "./set";

const files = (svgs: string[]): SetFile[] => svgs.map((svg, index) => ({ id: String(index), name: `${index}.svg`, svg }));
const icon = (body: string, root = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') => `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`;
const good = [icon('<path d="M3 3h18v18"/>'), icon('<path d="M3 21V3h18"/>'), icon('<circle cx="12" cy="12" r="9"/>')];

describe("checkSet", () => {
  it("finds nothing in a set that belongs together", () => {
    const report = checkSet(files(good));
    expect(report?.findings).toEqual([]);
    expect(report?.common).toMatchObject({ box: { x: 0, y: 0, width: 24, height: 24 }, stroke: 2, ends: "round round", colour: "currentColor" });
    expect(checkSet(files(good.slice(0, 1)))).toBeNull();
  });

  it("names every file that is different, and how", () => {
    const odd = [
      icon('<path d="M4 4h24v24"/>', 'viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'),
      icon('<path stroke="#D9480F" style="stroke-width: 1.5" d="M3 3h18v18"/>'),
      icon('<path stroke-linecap="square" d="M9 9h6v6"/>'),
      icon('<path d="M-3 3h18v18"/><path stroke="#f00" d="M3 3h1"/>'),
      "<svg",
    ];
    const report = checkSet(files([...good, ...odd]));
    expect(report?.unread).toEqual(["7"]);
    expect(report?.findings.map(({ id, trait, is, should }) => `${id} ${trait}: ${is} / ${should}`)).toEqual([
      "3 box: 0 0 32 32 / 0 0 24 24",
      "3 stroke: 1.5 / 2",
      "4 stroke: 1.5 / 2",
      "4 colours: #d9480f / currentColor",
      "5 ends: square round / round round",
      "5 size: 33 / 83",
      "6 colours: currentColor, #ff0000 / currentColor",
      "6 size: over / 83",
    ]);
    // Two colours may be meant.
    expect(report?.findings.find((one) => one.id === "6")?.fixable).toBe(false);
  });
});

describe("matchFile", () => {
  it("brings every icon of the smithy into line, also after the optimiser", () => {
    const set = files(SMITHY.map((one) => one.svg));
    const before = checkSet(set);
    if (!before) throw new Error("No report");
    expect(before.findings.length).toBeGreaterThan(3);
    const matched = set.map((file) => {
      const traits = before.findings.filter((one) => one.id === file.id && one.fixable).map((one) => one.trait);
      return { ...file, svg: traits.length ? matchFile(file.svg, before.common, traits) : file.svg };
    });
    expect(checkSet(matched)?.findings).toEqual([]);
    const small = matched.map((file) => ({ ...file, svg: run(optimize, file.svg, DEFAULT_SETTINGS).output }));
    expect(checkSet(small)?.findings).toEqual([]);
  });

  it("does not change how thick lines are when a drawing grows", () => {
    const report = checkSet(files(good));
    if (!report) throw new Error("No report");
    const next = matchFile(icon('<path d="M9 9h6v6"/><title>Late</title>'), report.common, ["size"]);
    const drawing = readDrawing(next);
    expect(drawing?.shapes[0].strokeWidth).toBeCloseTo(2, 3);
    const box = drawing && boundsOf(drawing);
    expect(box?.width).toBeCloseTo(20, 1);
    expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo(12, 2);
  });

  it("changes a value where it is written and leaves files alone that already match", () => {
    const report = checkSet(files(good));
    if (!report) throw new Error("No report");
    expect(matchFile(icon('<g style="stroke-width:1; opacity:.5"><path d="M3 3h18v18"/></g>'), report.common, ["stroke"])).toContain('style="stroke-width:2; opacity:.5"');
    expect(matchFile(good[0], report.common, ["box", "colours"])).toBe(good[0]);
    expect(TRAITS).toHaveLength(5);
  });

  it("reads and corrects files that keep their lines and colours in a style sheet", () => {
    // This is how Illustrator writes an icon.
    const styled = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><style>.cls-1{fill:none;stroke:#f00;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.5px;}</style></defs><path class="cls-1" d="M3 3h18v18"/></svg>';
    const report = checkSet(files([...good, styled]));
    expect(report?.findings.map(({ trait, is }) => `${trait} ${is}`)).toEqual(["stroke 1.5", "colours #ff0000"]);
    if (!report) return;
    const matched = matchFile(styled, report.common, TRAITS);
    expect(checkSet(files([...good, matched]))?.findings).toEqual([]);
  });

  it("tells icons apart that are drawn in hundredths of a unit", () => {
    const small = (side: string, body: string) => icon(body, `viewBox="0 0 ${side} ${side}" fill="#0b7a75"`);
    const list = [small(".024", '<path d="M.003 .003h.018v.018h-.018z"/>'), small(".024", '<path d="M.003 .003h.018v.018z"/>'), small(".032", '<path d="M.004 .004h.024v.024h-.024z"/>')];
    const report = checkSet(files(list));
    if (!report) throw new Error("No report");
    expect(report.findings.filter(({ trait }) => trait === "box")).toMatchObject([{ is: "0 0 0.032 0.032", should: "0 0 0.024 0.024" }]);
    const drawing = readDrawing(matchFile(list[2], report.common, ["box"]));
    expect(drawing?.box).toEqual({ x: 0, y: 0, width: 0.024, height: 0.024 });
    // Three quarters of the old size, in the middle of the new box.
    const bounds = drawing && boundsOf(drawing);
    expect(bounds?.x).toBeCloseTo(0.003, 6);
    expect(bounds?.width).toBeCloseTo(0.018, 6);
  });
});
