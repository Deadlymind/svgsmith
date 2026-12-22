/** Which shape lies under a point, and which one it became in another version of the file. */
import { cubicsOf, type Drawing, type DrawnShape, pointsOf, toShape } from "./drawing";
import { scaleOf } from "./matrix";
import { printPath } from "./path";

const paths = new WeakMap<DrawnShape, Path2D>();
let pen: CanvasRenderingContext2D | null = null;

function pathFor(shape: DrawnShape): Path2D {
  let path = paths.get(shape);
  if (!path) {
    path = new Path2D(printPath(shape.segments, 6));
    paths.set(shape, path);
  }
  return path;
}

/** The topmost shape at a place of the drawing. Lines may be missed by `reach`, which is in units of the drawing. */
export function shapeUnder(drawing: Drawing, x: number, y: number, reach: number): DrawnShape | null {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return null;
  for (let index = drawing.shapes.length - 1; index >= 0; index -= 1) {
    const shape = drawing.shapes[index];
    const at = toShape(shape, x, y);
    if (!at) continue;
    const path = pathFor(shape);
    if (shape.fill !== "none" && pen.isPointInPath(path, at.x, at.y, shape.evenOdd ? "evenodd" : "nonzero")) return shape;
    if (!shape.stroke && shape.fill !== "none") continue;
    pen.lineWidth = Math.max(shape.strokeWidth, reach * 2) / scaleOf(shape.matrix);
    if (pen.isPointInStroke(path, at.x, at.y)) return shape;
  }
  return null;
}

const enough = 60;

/**
 * The same shape in another version of the file. Steps of the optimiser rename, move and join elements, so it
 * is found by its points: the one that has most of them, and of two with as many the smaller one.
 */
export function counterpart(shape: DrawnShape, other: Drawing): DrawnShape | null {
  const nodes = pointsOf(shape).flatMap((outline) => outline.nodes);
  const every = Math.max(1, Math.ceil(nodes.length / enough));
  const some = nodes.filter((_, index) => index % every === 0);
  if (!some.length) return null;
  const near = Math.hypot(other.area.width, other.area.height) * 0.012;
  let best: { shape: DrawnShape; found: number; size: number } | null = null;
  for (const candidate of other.shapes) {
    const theirs = pointsOf(candidate).flatMap((outline) => outline.nodes);
    const found = some.filter((one) => theirs.some((their) => Math.abs(their.x - one.x) <= near && Math.abs(their.y - one.y) <= near)).length;
    if (found * 2 < some.length) continue;
    if (!best || found > best.found || (found === best.found && theirs.length < best.size)) best = { shape: candidate, found, size: theirs.length };
  }
  return best?.shape ?? null;
}

/** The outline of a shape in the coordinates of the drawing, to be drawn over the picture. */
export function outlineOf(shape: DrawnShape): string {
  const round = (value: number) => Number(value.toFixed(4));
  return cubicsOf(shape)
    .map(({ kind, points }) => (kind === "Z" ? "Z" : `${kind}${points.map((point) => `${round(point.x)} ${round(point.y)}`).join(" ")}`))
    .join("");
}
