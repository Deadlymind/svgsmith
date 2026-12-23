/**
 * The shapes of a file as something to take hold of: their points and handles in the coordinates of the
 * drawing, and a way to write a change back that leaves the rest of the text alone.
 */
import { normalizeColor } from "./color";
import { lookOf } from "./css";
import { applyChanges, attribute, type Change, changeAttribute, closing, declared, inherited, localName, type Markup, property, readMarkup, type Tag } from "./markup";
import { apply, IDENTITY, invert, type Matrix, multiply, parseTransform, type Point, scaleOf } from "./matrix";
import { num, parseLength, parseViewBox, type ViewBox } from "./parse";
import { decimalsOf, type Outline, outlines, parsePath, printPath, type Segment, toCubics, turningPoints } from "./path";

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

/** What is drawn inside of an element. */
export type Drawn = {
  shapes: DrawnShape[];
  /** How many elements draw something without outlines: text, pictures, repeated symbols. */
  foreign: number;
  /** How many are placed by styles, or in another way this app does not follow. */
  placed: number;
  /** Something changes how the shapes look: masks, clipping, filters, arrowheads. */
  effects: boolean;
};

export type Drawing = Drawn & {
  markup: Markup;
  /** The viewBox, or the area that width and height describe without one. */
  box: ViewBox;
  /** What a picture of the file shows. That is more than the viewBox when width and height have other proportions. */
  area: ViewBox;
  /** Its size in pixels when nothing else sizes it. */
  size: { width: number; height: number };
};

const SHAPES = new Set<string>(["path", "line", "polyline", "polygon", "rect", "circle", "ellipse"]);
/** What stands in here is drawn somewhere else, if at all. */
const ASIDE = new Set(["defs", "clipPath", "mask", "pattern", "marker", "symbol", "linearGradient", "radialGradient", "filter", "metadata", "title", "desc", "style", "script"]);
const OPAQUE = new Set(["text", "image", "use", "foreignObject"]);

/** Attributes that say where a basic shape stands. */
const GEOMETRY = ["x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points", "pathLength"];

/** What makes a shape look like more than its fill and its stroke. */
const EFFECTS = ["mask", "clip-path", "filter", "marker-start", "marker-mid", "marker-end", "marker"];

/** Ways of CSS to put an element somewhere else, each with rules of its own. Better not to touch these than to be wrong about them. */
const MOVES = ["transform", "translate", "rotate", "scale", "offset-path", "d"];
const byCss = (tag: Tag, names: readonly string[]): boolean => names.some((name) => tag.look?.has(name) || declared(attribute(tag, "style"), name) !== null);
/** Turning around another point than the corner of the drawing is something this app does not follow. */
const turnsAround = (tag: Tag): boolean => attribute(tag, "transform") !== null && property(tag, "transform-origin") !== null;

type Room = { width: number; height: number };

/** What a percentage is a part of: the inside of the nearest <svg> around. */
function roomAround(tag: Tag): Room {
  let svg = tag.parent;
  while (svg && localName(svg) !== "svg") svg = svg.parent;
  if (!svg?.parent) return svg ? frameOf(svg).box : { width: 300, height: 150 };
  return parseViewBox(attribute(svg, "viewBox")) ?? { width: number(svg, "width", null) ?? roomAround(svg).width, height: number(svg, "height", null) ?? roomAround(svg).height };
}

/** A length in the units of the drawing. Null when it cannot be read. */
export function lengthOf(tag: Tag, name: string, value: string): number | null {
  const plain = Number(value);
  if (Number.isFinite(plain)) return plain;
  if (/^[+-]?[\d.]+%$/.test(value)) {
    const { width, height } = roomAround(tag);
    return (Number.parseFloat(value) / 100) * (/^(?:[cf]?x[12]?|rx|width)$/.test(name) ? width : /^(?:[cf]?y[12]?|ry|height)$/.test(name) ? height : Math.hypot(width, height) / Math.SQRT2);
  }
  const length = parseLength(value.replace(/^-/, ""));
  return length === null ? null : value.startsWith("-") ? -length : length;
}

const number = (tag: Tag, name: string, fallback: number | null = 0): number | null => {
  const value = attribute(tag, name)?.trim();
  return value ? lengthOf(tag, name, value) : fallback;
};

/** Four curves this long make a circle that is off by less than three in ten thousand. */
const ROUND = 0.5522847498;
const n = (value: number) => num(value, 6);

/** The path data that draws the same as a basic shape. Null when the element draws nothing. */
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

/** The area a nested <svg> takes up, in the coordinates around it. */
export function windowOf(tag: Tag): ViewBox | null {
  const room = roomAround(tag);
  const [x, y, width, height] = [number(tag, "x"), number(tag, "y"), number(tag, "width", room.width), number(tag, "height", room.height)];
  return x === null || y === null || width === null || height === null ? null : { x, y, width, height };
}

/** How the contents of an <svg> are placed: its viewBox fitted into the area it takes up. */
function viewport(tag: Tag): Matrix | null {
  const own = parseViewBox(attribute(tag, "viewBox"));
  const area = windowOf(tag);
  if (!area) return null;
  const { x, y, width, height } = area;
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

/** A transform on the <svg> itself moves the finished picture, in pixels and about its middle. This is the same in the units of the drawing. */
export function rootMatrix(root: Tag): Matrix {
  const said = attribute(root, "transform");
  const own = said === null ? null : parseTransform(said);
  if (!own) return IDENTITY;
  const { area, size } = frameOf(root);
  const [sx, sy] = [size.width / area.width, size.height / area.height];
  const [x, y] = [area.x + area.width / 2, area.y + area.height / 2];
  return multiply([1 / sx, 0, 0, 1 / sy, x, y], multiply(own, [sx, 0, 0, sy, -x * sx, -y * sy]));
}

/** Says something about the file and is not drawn. */
const QUIET = new Set(["title", "desc", "metadata", "style", "defs", "script"]);

/** The same drawing with nothing on its <svg> that moves it: a group inside does so. Only then a crop and a turn can be worked out. */
export function settled(source: string): string {
  const markup = readMarkup(source);
  if (!markup || attribute(markup.root, "transform") === null) return source;
  const { root } = markup;
  const first = root.children.find((tag) => !QUIET.has(localName(tag)));
  const without = changeAttribute(root, "transform", null);
  if (!first) return applyChanges(source, without);
  const [name, end] = [`${root.name.slice(0, root.name.indexOf(":") + 1)}g`, closing(source, root)];
  const matrix = rootMatrix(root).map((value) => num(value, 6)).join(" ");
  return applyChanges(source, [...without, { from: first.start, to: first.start, text: `<${name} transform="matrix(${matrix})">` }, { from: end, to: end, text: `</${name}>` }]);
}

/** Of several versions a <switch> shows the first one that the browser understands. Null when that depends on who is looking. */
function chosen(tag: Tag): Tag | null | undefined {
  const own = tag.name.slice(0, tag.name.indexOf(":") + 1);
  const first = tag.children.find((one) => one.name === own + localName(one) && attribute(one, "requiredExtensions") === null);
  return first && attribute(first, "systemLanguage") !== null ? null : first;
}

/** What an element does to the coordinates of its contents. Null when this app does not understand it. */
const moveOf = (tag: Tag): Matrix | null => (!tag.parent ? rootMatrix(tag) : localName(tag) === "svg" ? viewport(tag) : parseTransform(attribute(tag, "transform")));

/** From the coordinates inside of an element to those of the drawing. */
export const placeOf = (tag: Tag): Matrix => multiply(tag.parent ? placeOf(tag.parent) : IDENTITY, moveOf(tag) ?? IDENTITY);

/** The colour a page paints behind the whole drawing. */
export function groundOf(root: Tag): string | null {
  const said = declared(attribute(root, "style"), "background-color") ?? declared(attribute(root, "style"), "background");
  return said && normalizeColor(said) ? said : null;
}

/** Everything that is drawn inside of some elements, or by them. `uses` also follows repeated shapes; they look like their original there. */
export function shapesIn(markup: Markup, start: readonly Tag[], around: Matrix, uses = false): Drawn {
  const found: Drawn = { shapes: [], foreign: 0, placed: 0, effects: false };
  // How large a pixel of the picture is in the units of the drawing. Some strokes stay as wide as that.
  const { area, size } = frameOf(markup.root);
  const pixel = area.width / size.width;
  const visit = (tag: Tag, outer: Matrix, depth: number) => {
    const name = localName(tag);
    if (ASIDE.has(name) || property(tag, "display") === "none") return;
    if (OPAQUE.has(name) && !(uses && name === "use" && depth < 9)) {
      found.foreign += 1;
      return;
    }
    const own = moveOf(tag);
    if (!own || turnsAround(tag) || byCss(tag, MOVES) || (SHAPES.has(name) && byCss(tag, GEOMETRY))) {
      found.placed += 1;
      return;
    }
    for (const effect of EFFECTS) if (!/^(?:none|normal)?$/.test(property(tag, effect) ?? "")) found.effects = true;
    const matrix = multiply(outer, own);
    if (SHAPES.has(name)) {
      const kind = name as ShapeKind;
      const { segments } = parsePath(pathOf(tag, kind) ?? "");
      if (segments.length < 2 || inherited(tag, "visibility") === "hidden") return;
      const stroke = inherited(tag, "stroke");
      const width = lengthOf(tag, "stroke-width", inherited(tag, "stroke-width") ?? "1") ?? 0;
      found.shapes.push({
        index: tag.index,
        tag,
        kind,
        segments,
        matrix,
        fill: kind === "line" ? "none" : inherited(tag, "fill"),
        stroke: stroke === "none" ? null : stroke,
        strokeWidth: stroke && stroke !== "none" ? width * (/non-scaling-stroke/.test(property(tag, "vector-effect") ?? "") ? pixel : scaleOf(matrix)) : 0,
        evenOdd: inherited(tag, "fill-rule") === "evenodd",
      });
      return;
    }
    if (name === "switch") {
      const one = chosen(tag);
      if (one) visit(one, matrix, depth);
      else if (one === null) found.foreign += 1;
      return;
    }
    if (name === "use") {
      const id = /^\s*#(.+?)\s*$/.exec(attribute(tag, "href") ?? attribute(tag, "xlink:href") ?? "")?.[1];
      const original = id && markup.tags.find((one) => attribute(one, "id") === id);
      if (original && localName(original) !== "symbol") visit(original, multiply(matrix, [1, 0, 0, 1, number(tag, "x") ?? 0, number(tag, "y") ?? 0]), depth + 1);
      else if (original) found.foreign += 1;
      return;
    }
    for (const child of tag.children) visit(child, matrix, depth);
  };
  for (const tag of start) visit(tag, around, 0);
  return found;
}

/** Null when the text cannot be read at all. */
export function readDrawing(source: string): Drawing | null {
  const markup = readMarkup(source);
  if (!markup || localName(markup.root) !== "svg") return null;
  return { markup, ...frameOf(markup.root), ...shapesIn(markup, [markup.root], IDENTITY) };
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

/** The room an outline takes, without its stroke. Null when it has no lines. */
export function outlineBox(curves: ReturnType<typeof toCubics>): ViewBox | null {
  let [left, top, right, bottom] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const add = (x: number, y: number) => {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  };
  let pen: Point = { x: 0, y: 0 };
  let start = pen;
  for (const { kind, points } of curves) {
    const end = kind === "Z" ? start : points[points.length - 1];
    if (kind === "M") start = end;
    if (kind === "C") {
      const [b, c] = points;
      for (const x of turningPoints(pen.x, b.x, c.x, end.x)) add(x, end.y);
      for (const y of turningPoints(pen.y, b.y, c.y, end.y)) add(end.x, y);
    }
    // A moveto alone paints nothing.
    if (kind !== "M") {
      add(pen.x, pen.y);
      add(end.x, end.y);
    }
    pen = end;
  }
  return right >= left ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

export const wider = (box: ViewBox, by: number): ViewBox => ({ x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 });

function around(one: ViewBox | null, other: ViewBox): ViewBox {
  if (!one) return other;
  const [x, y] = [Math.min(one.x, other.x), Math.min(one.y, other.y)];
  return { x, y, width: Math.max(one.x + one.width, other.x + other.width) - x, height: Math.max(one.y + one.height, other.y + other.height) - y };
}

/**
 * The box around everything the shapes paint, strokes included. Null when there is nothing to measure, or when
 * the file holds things only a browser can measure.
 */
export function boundsOf(drawing: Drawing): ViewBox | null {
  if (drawing.foreign || drawing.placed || drawing.effects) return null;
  let all: ViewBox | null = null;
  for (const shape of drawing.shapes) {
    const box = shape.fill === "none" && !shape.stroke ? null : outlineBox(cubicsOf(shape));
    if (box) all = around(all, wider(box, shape.strokeWidth / 2));
  }
  return all;
}

/** Whether something reaches over the edge of the viewBox by more than a hair, and is cut off there. */
export function sticksOut(box: ViewBox, bounds: ViewBox | null): boolean {
  if (!bounds) return false;
  const hair = Math.max(box.width, box.height) / 200;
  return bounds.x < box.x - hair || bounds.y < box.y - hair || bounds.x + bounds.width > box.x + box.width + hair || bounds.y + bounds.height > box.y + box.height + hair;
}
