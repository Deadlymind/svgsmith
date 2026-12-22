/**
 * The shapes of a file as something to take hold of: their points and handles in the coordinates of the
 * drawing, and a way to write a change back that leaves the rest of the text alone.
 */
import { lookOf } from "./css";
import { applyChanges, attribute, type Change, changeAttribute, closing, declared, inherited, localName, type Markup, property, readMarkup, type Tag } from "./markup";
import { apply, IDENTITY, invert, type Matrix, multiply, parseTransform, type Point, scaleOf } from "./matrix";
import { num, parseLength, parseViewBox, type ViewBox } from "./parse";
import { decimalsOf, type Outline, outlines, parsePath, printPath, type Segment, toCubics } from "./path";

export type ShapeKind = "path" | "line" | "polyline" | "polygon" | "rect" | "circle" | "ellipse";

export type DrawnShape = {
  /** Position of the element among all elements of the file. It names the shape while the file is edited. */
  index: number;
  tag: Tag;
  kind: ShapeKind;
  /** The outline in the element's own coordinates. */
  segments: Segment[];
  /** From there to the coordinates of the viewBox. */
  matrix: Matrix;
  fill: string | null;
  stroke: string | null;
  /** Width of the stroke in the coordinates of the viewBox, 0 without one. */
  strokeWidth: number;
  evenOdd: boolean;
};

export type Drawing = {
  markup: Markup;
  /** The viewBox, or the area that width and height describe without one. */
  box: ViewBox;
  /** What a picture of the file shows. That is more than the viewBox when width and height have other proportions. */
  area: ViewBox;
  /** Its size in pixels when nothing else sizes it. */
  size: { width: number; height: number };
  shapes: DrawnShape[];
  /** Elements that draw something this app cannot take apart: text, pictures, repeated symbols, odd transformations. */
  skipped: number;
  /** Something changes how the shapes look: masks, clipping, filters. */
  effects: boolean;
};

const SHAPES = new Set<string>(["path", "line", "polyline", "polygon", "rect", "circle", "ellipse"]);
/** What stands in here is drawn somewhere else, if at all. */
const ASIDE = new Set(["defs", "clipPath", "mask", "pattern", "marker", "symbol", "linearGradient", "radialGradient", "filter", "metadata", "title", "desc", "style", "script"]);
const OPAQUE = new Set(["text", "image", "use", "foreignObject", "switch"]);

/** Attributes that say where a basic shape stands. */
const GEOMETRY = ["x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points", "pathLength"];

/** Ways of CSS to put an element somewhere else, each with rules of its own. Better not to touch these than to be wrong about them. */
const MOVES = ["transform", "translate", "rotate", "scale", "offset-path", "d"];
const byCss = (tag: Tag, names: readonly string[]): boolean => names.some((name) => tag.look?.has(name) || declared(attribute(tag, "style"), name) !== null);
/** Turning around another point than the corner of the drawing is something this app does not follow. */
const turnsAround = (tag: Tag): boolean => attribute(tag, "transform") !== null && property(tag, "transform-origin") !== null;

const number = (tag: Tag, name: string, fallback = 0): number | null => {
  const value = attribute(tag, name)?.trim();
  if (!value) return fallback;
  const plain = Number(value);
  if (Number.isFinite(plain)) return plain;
  const length = parseLength(value.replace(/^-/, ""));
  return length === null ? null : value.startsWith("-") ? -length : length;
};

/** Four curves this long make a circle that is off by less than three in ten thousand. */
const ROUND = 0.5522847498;
const n = (value: number) => num(value, 6);

/** The path data that draws the same as a basic shape. Null when the element draws nothing or uses percentages. */
function pathOf(tag: Tag, kind: ShapeKind): string | null {
  if (kind === "path") return attribute(tag, "d");
  if (kind === "line") {
    const [x1, y1, x2, y2] = [number(tag, "x1"), number(tag, "y1"), number(tag, "x2"), number(tag, "y2")];
    return x1 === null || y1 === null || x2 === null || y2 === null ? null : `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;
  }
  if (kind === "polyline" || kind === "polygon") {
    const values = (attribute(tag, "points") ?? "").match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? [];
    if (values.length < 4) return null;
    const pairs: string[] = [];
    for (let i = 0; i + 1 < values.length; i += 2) pairs.push(`${Number(values[i])} ${Number(values[i + 1])}`);
    return `M${pairs.join("L")}${kind === "polygon" ? "Z" : ""}`;
  }
  let [x, y, rx, ry]: (number | null)[] = [0, 0, 0, 0];
  if (kind === "rect") {
    const [w, h] = [number(tag, "width"), number(tag, "height")];
    [x, y] = [number(tag, "x"), number(tag, "y")];
    if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return null;
    [rx, ry] = [number(tag, "rx", Number.NaN), number(tag, "ry", Number.NaN)];
    if (rx === null || ry === null) return null;
    // One radius alone counts for both, and neither can be more than half a side.
    const [a, b] = [Number.isNaN(rx) ? ry : rx, Number.isNaN(ry) ? rx : ry];
    [rx, ry] = [Math.min(a || 0, w / 2), Math.min(b || 0, h / 2)];
    if (rx <= 0 || ry <= 0) return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
    const [cx, cy] = [rx * (1 - ROUND), ry * (1 - ROUND)];
    return [
      `M${n(x + rx)} ${n(y)}L${n(x + w - rx)} ${n(y)}`,
      `C${n(x + w - cx)} ${n(y)} ${n(x + w)} ${n(y + cy)} ${n(x + w)} ${n(y + ry)}L${n(x + w)} ${n(y + h - ry)}`,
      `C${n(x + w)} ${n(y + h - cy)} ${n(x + w - cx)} ${n(y + h)} ${n(x + w - rx)} ${n(y + h)}L${n(x + rx)} ${n(y + h)}`,
      `C${n(x + cx)} ${n(y + h)} ${n(x)} ${n(y + h - cy)} ${n(x)} ${n(y + h - ry)}L${n(x)} ${n(y + ry)}`,
      `C${n(x)} ${n(y + cy)} ${n(x + cx)} ${n(y)} ${n(x + rx)} ${n(y)}Z`,
    ].join("");
  }
  [x, y] = [number(tag, "cx"), number(tag, "cy")];
  [rx, ry] = kind === "circle" ? [number(tag, "r"), number(tag, "r")] : [number(tag, "rx"), number(tag, "ry")];
  if (x === null || y === null || !rx || !ry || rx < 0 || ry < 0) return null;
  const [kx, ky] = [rx * ROUND, ry * ROUND];
  return [
    `M${n(x)} ${n(y - ry)}C${n(x + kx)} ${n(y - ry)} ${n(x + rx)} ${n(y - ky)} ${n(x + rx)} ${n(y)}`,
    `C${n(x + rx)} ${n(y + ky)} ${n(x + kx)} ${n(y + ry)} ${n(x)} ${n(y + ry)}`,
    `C${n(x - kx)} ${n(y + ry)} ${n(x - rx)} ${n(y + ky)} ${n(x - rx)} ${n(y)}`,
    `C${n(x - rx)} ${n(y - ky)} ${n(x - kx)} ${n(y - ry)} ${n(x)} ${n(y - ry)}Z`,
  ].join("");
}

/** How the contents of an <svg> are placed: its viewBox fitted into the area it takes up. */
function viewport(tag: Tag, box: ViewBox): Matrix | null {
  const own = parseViewBox(attribute(tag, "viewBox"));
  const [x, y, width, height] = [number(tag, "x"), number(tag, "y"), number(tag, "width", box.width), number(tag, "height", box.height)];
  if (x === null || y === null || width === null || height === null) return null;
  if (!own) return [1, 0, 0, 1, x, y];
  const [sx, sy] = [width / own.width, height / own.height];
  const how = attribute(tag, "preserveAspectRatio")?.trim() ?? "xMidYMid meet";
  if (how.startsWith("none")) return [sx, 0, 0, sy, x - own.x * sx, y - own.y * sy];
  const scale = how.includes("slice") ? Math.max(sx, sy) : Math.min(sx, sy);
  const free = (letter: "x" | "Y", room: number) => (how.includes(`${letter}Min`) ? 0 : how.includes(`${letter}Max`) ? room : room / 2);
  return [scale, 0, 0, scale, x + free("x", width - own.width * scale) - own.x * scale, y + free("Y", height - own.height * scale) - own.y * scale];
}

/** The part of the plane that ends up in the picture, and how large the picture is. */
function frameOf(root: Tag): Pick<Drawing, "box" | "area" | "size"> {
  const [w, h] = [parseLength(attribute(root, "width")), parseLength(attribute(root, "height"))];
  const own = parseViewBox(attribute(root, "viewBox"));
  if (!own) {
    const size = { width: w ?? 300, height: h ?? 150 };
    const box = { x: 0, y: 0, ...size };
    return { box, area: box, size };
  }
  const ratio = own.width / own.height;
  const size = { width: w ?? (h ? h * ratio : own.width), height: h ?? (w ? w / ratio : own.height) };
  const how = attribute(root, "preserveAspectRatio") ?? "";
  if (how.includes("none") || Math.abs(size.width / size.height / ratio - 1) < 1e-4) return { box: own, area: own, size };
  const [sx, sy] = [size.width / own.width, size.height / own.height];
  const scale = how.includes("slice") ? Math.max(sx, sy) : Math.min(sx, sy);
  const [width, height] = [size.width / scale, size.height / scale];
  const before = (letter: "x" | "Y", room: number) => (how.includes(`${letter}Min`) ? 0 : how.includes(`${letter}Max`) ? room : room / 2);
  return { box: own, area: { x: own.x - before("x", width - own.width), y: own.y - before("Y", height - own.height), width, height }, size };
}

/** Null when the text cannot be read at all. */
export function readDrawing(source: string): Drawing | null {
  const markup = readMarkup(source);
  if (!markup || localName(markup.root) !== "svg") return null;
  const { box, area, size } = frameOf(markup.root);
  const drawing: Drawing = { markup, box, area, size, shapes: [], skipped: 0, effects: false };
  const visit = (tag: Tag, outer: Matrix) => {
    const name = localName(tag);
    if (ASIDE.has(name) || property(tag, "display") === "none") return;
    if (OPAQUE.has(name)) {
      drawing.skipped += 1;
      return;
    }
    const own = tag === markup.root ? IDENTITY : name === "svg" ? viewport(tag, box) : parseTransform(attribute(tag, "transform"));
    if (!own || turnsAround(tag) || byCss(tag, MOVES) || (SHAPES.has(name) && byCss(tag, GEOMETRY))) {
      drawing.skipped += 1;
      return;
    }
    for (const effect of ["mask", "clip-path", "filter"]) if (/url\(/.test(property(tag, effect) ?? "")) drawing.effects = true;
    const matrix = multiply(outer, own);
    if (SHAPES.has(name)) {
      const kind = name as ShapeKind;
      const d = pathOf(tag, kind);
      const { segments } = parsePath(d ?? "");
      if (d === null && tag.attributes.some((one) => GEOMETRY.includes(one.name) && one.value.includes("%"))) drawing.skipped += 1;
      if (segments.length < 2 || inherited(tag, "visibility") === "hidden") return;
      const stroke = inherited(tag, "stroke");
      const width = parseLength(inherited(tag, "stroke-width") ?? "1") ?? 0;
      drawing.shapes.push({
        index: tag.index,
        tag,
        kind,
        segments,
        matrix,
        fill: kind === "line" ? "none" : inherited(tag, "fill"),
        stroke: stroke === "none" ? null : stroke,
        strokeWidth: stroke && stroke !== "none" ? width * (/non-scaling-stroke/.test(property(tag, "vector-effect") ?? "") ? 1 : scaleOf(matrix)) : 0,
        evenOdd: inherited(tag, "fill-rule") === "evenodd",
      });
      return;
    }
    for (const child of tag.children) visit(child, matrix);
  };
  visit(markup.root, IDENTITY);
  return drawing;
}

export const shapeAt = (drawing: Drawing, index: number | null): DrawnShape | undefined => drawing.shapes.find((shape) => shape.index === index);

export type Round = { cx: number; cy: number; rx: number; ry: number };

/** Circles and ellipses are not taken apart. They are held at their middle and pulled wider at their rim. */
export function roundOf({ kind, tag }: DrawnShape): Round | null {
  if (kind !== "circle" && kind !== "ellipse") return null;
  const value = (name: string) => number(tag, name) ?? 0;
  return { cx: value("cx"), cy: value("cy"), rx: value(kind === "circle" ? "r" : "rx"), ry: value(kind === "circle" ? "r" : "ry") };
}

/** All outlines of a shape in the coordinates of the drawing. */
export function pointsOf(shape: DrawnShape): Outline[] {
  const place = <T extends Point>(point: T): T => ({ ...point, ...apply(shape.matrix, point.x, point.y) });
  const round = roundOf(shape);
  if (round) {
    const { cx, cy, rx, ry } = round;
    const middle = { x: cx, y: cy, ends: [], into: null, out: place({ x: cx + rx, y: cy, segment: 0 }) };
    return [{ closed: true, nodes: [{ ...place(middle), into: shape.kind === "ellipse" ? place({ x: cx, y: cy - ry, segment: 0 }) : null }] }];
  }
  return outlines(shape.segments).map((outline) => ({
    closed: outline.closed,
    nodes: outline.nodes.map((node) => ({ ...place(node), into: node.into && place(node.into), out: node.out && place(node.out) })),
  }));
}

/** From the drawing back to the shape's own coordinates. */
export function toShape(shape: DrawnShape, x: number, y: number): Point | null {
  const back = invert(shape.matrix);
  return back && apply(back, x, y);
}

/**
 * The look an element would lose, or take on, by becoming a path: rules for "rect" no longer reach it, rules for
 * "path" suddenly do. What it had before is written into the element.
 */
function keepLook({ rules }: Markup, tag: Tag): string {
  if (!rules) return "";
  const after = lookOf(rules, tag, "path");
  const properties = new Set([...(tag.look?.keys() ?? []), ...(after?.keys() ?? [])]);
  return [...properties]
    .filter((name) => tag.look?.get(name)?.value !== after?.get(name)?.value && declared(attribute(tag, "style"), name) === null)
    .map((name) => `${name}:${tag.look?.get(name)?.value ?? attribute(tag, name) ?? "unset"}`)
    .join(";");
}

/** The changes that turn a rectangle, circle and so on into a path with these data. */
function asPath(markup: Markup, tag: Tag, d: string): Change[] {
  const { source } = markup;
  const prefix = tag.name.slice(0, tag.name.indexOf(":") + 1);
  const changes: Change[] = [{ from: tag.start + 1, to: tag.start + 1 + tag.name.length, text: `${prefix}path d="${d}"` }];
  const look = keepLook(markup, tag);
  if (look) changes.push(...changeAttribute(tag, "style", [attribute(tag, "style")?.trim().replace(/;$/, ""), look].filter(Boolean).join(";")));
  for (const name of GEOMETRY) changes.push(...changeAttribute(tag, name, null));
  if (!tag.empty) {
    const end = closing(source, tag);
    changes.push({ from: end + 2, to: end + 2 + tag.name.length, text: `${prefix}path` });
  }
  return changes;
}

/**
 * Writes an edited outline back into the file. Lines and polygons stay what they are as long as their
 * points still fit, everything else becomes a path. `digits` is how exact the new numbers have to be.
 */
export function writeShape(drawing: Drawing, shape: DrawnShape, segments: readonly Segment[], digits: number): string {
  const { source } = drawing.markup;
  const { tag, kind } = shape;
  const straight = segments.every((one) => one.kind === "L" || one.kind === "Z" || one.kind === "M") && segments.filter((one) => one.kind === "M").length === 1;
  const corners = segments.filter((one) => one.kind !== "Z");
  if (kind === "path") return applyChanges(source, changeAttribute(tag, "d", printPath(segments, Math.max(digits, decimalsOf(attribute(tag, "d") ?? "")))));
  if (kind === "line" && straight && corners.length === 2) {
    const [a, b] = corners;
    const values = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    return applyChanges(source, Object.entries(values).flatMap(([name, value]) => (Math.abs(value - (number(tag, name) ?? Number.NaN)) < 1e-9 ? [] : changeAttribute(tag, name, num(value, digits)))));
  }
  if ((kind === "polyline" || kind === "polygon") && straight && corners.length > 1) {
    const exact = Math.max(digits, decimalsOf(attribute(tag, "points") ?? ""));
    return applyChanges(source, changeAttribute(tag, "points", corners.map((one) => `${num(one.x, exact)},${num(one.y, exact)}`).join(" ")));
  }
  return applyChanges(source, asPath(drawing.markup, tag, printPath(segments, Math.max(digits, 3))));
}

/** Moves a circle or an ellipse, or changes its radius. Nothing but the numbers concerned is written anew. */
export function writeRound(drawing: Drawing, shape: DrawnShape, next: Round, digits: number): string {
  const before = roundOf(shape);
  if (!before) return drawing.markup.source;
  const names = shape.kind === "circle" ? { cx: "cx", cy: "cy", rx: "r" } : { cx: "cx", cy: "cy", rx: "rx", ry: "ry" };
  return applyChanges(
    drawing.markup.source,
    Object.entries(names).flatMap(([key, name]) => {
      const value = next[key as keyof Round];
      return Math.abs(value - before[key as keyof Round]) < 1e-9 ? [] : changeAttribute(shape.tag, name, num(value, digits));
    }),
  );
}

/** Takes a whole element out, with the blank line it would leave. */
export function removeShape(drawing: Drawing, shape: DrawnShape): string {
  const { source } = drawing.markup;
  let from = shape.tag.start;
  while (from > 0 && (source[from - 1] === " " || source[from - 1] === "\t")) from -= 1;
  if (source[from - 1] !== "\n" || !/^[ \t]*\r?\n/.test(source.slice(shape.tag.end))) from = shape.tag.start;
  else from -= 1;
  return source.slice(0, from) + source.slice(shape.tag.end);
}

// ---------------------------------------------------------------------------------------------
// How much room the drawing takes

/** The outline as lines and cubic curves in the coordinates of the drawing. */
export const cubicsOf = (shape: DrawnShape) => toCubics(shape.segments).map(({ kind, points }) => ({ kind, points: points.map((point) => apply(shape.matrix, point.x, point.y)) }));

/** Where a cubic curve turns back between its ends, in one direction. */
function turns(a: number, b: number, c: number, d: number): number[] {
  const [p, q, r] = [d - 3 * c + 3 * b - a, 2 * (c - 2 * b + a), b - a];
  const at = (t: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
  const roots: number[] = [];
  if (Math.abs(p) < 1e-12) {
    if (Math.abs(q) > 1e-12) roots.push(-r / q);
  } else {
    const under = q * q - 4 * p * r;
    if (under >= 0) roots.push((-q + Math.sqrt(under)) / (2 * p), (-q - Math.sqrt(under)) / (2 * p));
  }
  return roots.filter((t) => t > 0 && t < 1).map(at);
}

/**
 * A browser measures in pixels, and is always off by a hair. Where the shapes themselves say nearly the same,
 * their exact edge counts.
 */
export function snapBox(measured: ViewBox, exact: ViewBox | null): ViewBox {
  if (!exact) return measured;
  const near = Math.max(measured.width, measured.height) * 0.004;
  const pick = (one: number, other: number) => (Math.abs(one - other) <= near ? other : one);
  const [left, top] = [pick(measured.x, exact.x), pick(measured.y, exact.y)];
  const right = pick(measured.x + measured.width, exact.x + exact.width);
  const bottom = pick(measured.y + measured.height, exact.y + exact.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * The box around everything the shapes paint, strokes included. Null when there is nothing to measure, or when
 * the file holds things only a browser can measure.
 */
export function boundsOf(drawing: Drawing): ViewBox | null {
  if (drawing.skipped || drawing.effects) return null;
  let [left, top, right, bottom] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const shape of drawing.shapes) {
    if (shape.fill === "none" && !shape.stroke) continue;
    const half = shape.strokeWidth / 2;
    const add = (x: number, y: number) => {
      left = Math.min(left, x - half);
      right = Math.max(right, x + half);
      top = Math.min(top, y - half);
      bottom = Math.max(bottom, y + half);
    };
    let pen: Point = { x: 0, y: 0 };
    let start = pen;
    for (const { kind, points } of cubicsOf(shape)) {
      const end = kind === "Z" ? start : points[points.length - 1];
      if (kind === "M") start = end;
      if (kind === "C") {
        const [b, c] = points;
        for (const x of turns(pen.x, b.x, c.x, end.x)) add(x, end.y);
        for (const y of turns(pen.y, b.y, c.y, end.y)) add(end.x, y);
      }
      // A moveto alone paints nothing.
      if (kind !== "M") {
        add(pen.x, pen.y);
        add(end.x, end.y);
      }
      pen = end;
    }
  }
  return right >= left ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

/** Whether something reaches over the edge of the viewBox by more than a hair, and is cut off there. */
export function sticksOut(box: ViewBox, bounds: ViewBox | null): boolean {
  if (!bounds) return false;
  const hair = Math.max(box.width, box.height) / 200;
  return bounds.x < box.x - hair || bounds.y < box.y - hair || bounds.x + bounds.width > box.x + box.width + hair || bounds.y + bounds.height > box.y + box.height + hair;
}
