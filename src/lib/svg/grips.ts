/** Everything in a drawing that can be taken hold of, and what happens when it is moved. */
import { type DrawnShape, type Drawing, pointsOf, removeShape, roundOf, shapeAt, toShape, writeRound, writeShape } from "./drawing";
import { type Point, scaleOf } from "./matrix";
import type { ViewBox } from "./parse";
import { type Handle, moveHandle, moveNode, type NodeRef, removeNode, splitAfter } from "./path";

export type Grip = Point & { shape: number; ref: NodeRef; part: "node" | Handle };

/**
 * The points of one shape or of all of them, in the order they are drawn. Handles that lie on their point are
 * left out, and among all the others the rims of small circles too: a rivet is one point.
 */
export function gripsOf(drawing: Drawing, only?: number | null): Grip[] {
  const size = Math.max(drawing.box.width, drawing.box.height);
  const grips: Grip[] = [];
  for (const shape of drawing.shapes) {
    if (only !== undefined && shape.index !== only) continue;
    const tiny = size * (only === undefined && roundOf(shape) ? 0.03 : 1e-4);
    pointsOf(shape).forEach((outline, index) => {
      outline.nodes.forEach((node, at) => {
        const ref = { outline: index, node: at };
        grips.push({ x: node.x, y: node.y, shape: shape.index, ref, part: "node" });
        for (const part of ["into", "out"] as const) {
          const handle = node[part];
          if (handle && Math.hypot(handle.x - node.x, handle.y - node.y) > tiny) grips.push({ x: handle.x, y: handle.y, shape: shape.index, ref, part });
        }
      });
    });
  }
  return grips;
}

/** The grip next to a place, if one is within reach. Between two that are as good as equally near, the point wins. */
export function nearestGrip(grips: readonly Grip[], x: number, y: number, reach: number): Grip | null {
  let best: Grip | null = null;
  let least = reach;
  for (const grip of grips) {
    const distance = Math.hypot(grip.x - x, grip.y - y) - (grip.part === "node" ? reach * 0.1 : 0);
    if (distance < least) {
      best = grip;
      least = distance;
    }
  }
  return best;
}

export const sameGrip = (a: Grip | null, b: Grip | null): boolean =>
  a === b || (a !== null && b !== null && a.shape === b.shape && a.part === b.part && a.ref.outline === b.ref.outline && a.ref.node === b.ref.node);

/** Decimals that are worth writing in the coordinates of a shape, when `digits` are worth it in the drawing. */
const digitsIn = (shape: DrawnShape, digits: number): number => {
  const scale = scaleOf(shape.matrix);
  return Math.min(8, Math.max(0, Math.round(digits + (scale > 0 ? Math.log10(scale) : 0))));
};

const settle = (value: number, digits: number) => Number(value.toFixed(digits));

/** Moves a grip to a place in the drawing. The rest of the file stays as it was written. */
export function moveGrip(drawing: Drawing, grip: Grip, x: number, y: number, digits: number, free = false): string {
  const shape = shapeAt(drawing, grip.shape);
  const place = shape && toShape(shape, x, y);
  if (!shape || !place) return drawing.markup.source;
  const exact = digitsIn(shape, digits);
  const [px, py] = [settle(place.x, exact), settle(place.y, exact)];
  const round = roundOf(shape);
  if (round) {
    const { cx, cy } = round;
    // The rim of a circle can be pulled in any direction, that of an ellipse along its axes.
    const reach = settle(shape.kind === "circle" ? Math.hypot(place.x - cx, place.y - cy) : grip.part === "out" ? Math.abs(place.x - cx) : Math.abs(place.y - cy), exact) || 10 ** -exact;
    const next = grip.part === "node" ? { ...round, cx: px, cy: py } : grip.part === "out" ? { ...round, rx: reach } : { ...round, ry: reach };
    return writeRound(drawing, shape, next, exact);
  }
  const segments = grip.part === "node" ? moveNode(shape.segments, grip.ref, px, py) : moveHandle(shape.segments, grip.ref, grip.part, px, py, free);
  return writeShape(drawing, shape, segments, exact);
}

/** Takes a point out. A handle is folded into its point, and the last points take their whole shape with them. */
export function removeGrip(drawing: Drawing, grip: Grip, digits: number): { source: string; whole: boolean } {
  const shape = shapeAt(drawing, grip.shape);
  if (!shape) return { source: drawing.markup.source, whole: false };
  const exact = digitsIn(shape, digits);
  if (roundOf(shape)) return { source: removeShape(drawing, shape), whole: true };
  if (grip.part !== "node") {
    const node = pointsOf({ ...shape, matrix: [1, 0, 0, 1, 0, 0] })[grip.ref.outline].nodes[grip.ref.node];
    return { source: writeShape(drawing, shape, moveHandle(shape.segments, grip.ref, grip.part, node.x, node.y, true), exact), whole: false };
  }
  const left = removeNode(shape.segments, grip.ref);
  return left ? { source: writeShape(drawing, shape, left, exact), whole: false } : { source: removeShape(drawing, shape), whole: true };
}

/** Adds a point halfway to the next one. */
export function addAfter(drawing: Drawing, grip: Grip, digits: number): string {
  const shape = shapeAt(drawing, grip.shape);
  return shape ? writeShape(drawing, shape, splitAfter(shape.segments, grip.ref), digitsIn(shape, digits) + 1) : drawing.markup.source;
}

// ---------------------------------------------------------------------------------------------
// The marks on the drawing

export type Mark = Point & { handles: Point[] };

export function marksOf(drawing: Drawing, only?: number | null): Mark[] {
  const marks: Mark[] = [];
  for (const grip of gripsOf(drawing, only)) {
    if (grip.part === "node") marks.push({ x: grip.x, y: grip.y, handles: [] });
    else marks[marks.length - 1].handles.push({ x: grip.x, y: grip.y });
  }
  return marks;
}

/** What stands across the marks from one side to the other, whatever the units of the drawing are. */
export const MARKS_ACROSS = 1000;
const n = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * All marks as three paths, so that hundreds of them cost no more than three elements. A line that is as
 * good as no line at all is painted as a dot, or as a square with square ends. The box is always equally wide
 * here: a drawing that is a hundredth of a unit wide gets its marks in the right places, too.
 */
export function marksToPaths(marks: readonly Mark[], box: ViewBox): { points: string; tips: string; lines: string } {
  const scale = MARKS_ACROSS / box.width;
  const at = ({ x, y }: Point) => `${n((x - box.x) * scale)} ${n((y - box.y) * scale)}`;
  let [points, tips, lines] = ["", "", ""];
  for (const mark of marks) {
    points += `M${at(mark)}h.001`;
    for (const handle of mark.handles) {
      lines += `M${at(mark)}L${at(handle)}`;
      tips += `M${at(handle)}h.001`;
    }
  }
  return { points, tips, lines };
}

/** For every mark the nearest of the old ones, where it can start from on its way to its place. */
export function startOf(marks: readonly Mark[], before: readonly Mark[]): Mark[] {
  return marks.map((mark) => {
    let best: Mark | null = null;
    let least = Number.POSITIVE_INFINITY;
    for (const old of before) {
      const distance = (old.x - mark.x) ** 2 + (old.y - mark.y) ** 2;
      if (distance < least) [best, least] = [old, distance];
    }
    if (!best) return mark;
    const from = best;
    return { x: from.x, y: from.y, handles: mark.handles.map((handle, index) => from.handles[index] ?? from) };
  });
}

export const between = (from: readonly Mark[], to: readonly Mark[], share: number): Mark[] =>
  to.map((mark, index) => {
    const old = from[index];
    const mix = (a: number, b: number) => a + (b - a) * share;
    return { x: mix(old.x, mark.x), y: mix(old.y, mark.y), handles: mark.handles.map((handle, at) => ({ x: mix(old.handles[at].x, handle.x), y: mix(old.handles[at].y, handle.y) })) };
  });
