/** Android's VectorDrawable: the same outlines in another format, with a much smaller vocabulary. */
import { normalizeColor } from "./color";
import { cubicsOf, type DrawnShape, groundOf, lengthOf, outlineBox, placeOf, readDrawing, shapesIn, wider, windowOf } from "./drawing";
import { attribute, inherited, localName, property, type Tag } from "./markup";
import { apply, IDENTITY, invert, type Matrix, multiply, parseTransform, scaleOf } from "./matrix";
import { finerBy, num, type ViewBox } from "./parse";
import { parsePath, type Segment, toCubics } from "./path";
import { traitsOf } from "./traits";

/** What Android's format has no place for, or shows in another way. */
export type Loss =
  | "text"
  | "placed"
  | "motion"
  | "clipping"
  | "masks"
  | "filters"
  | "patterns"
  | "gradients"
  | "dashes"
  | "strokes"
  | "markers"
  | "blending"
  | "opacity"
  | "colours"
  | "rules"
  | "long"
  | "nothing";
export type AndroidResult = { xml: string; lost: Loss[] };

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** "arrow-left.svg" becomes "arrow_left", which is all that Android allows in the name of a resource. */
export function drawableName(name: string): string {
  const plain = name
    .replace(/\.svg$/i, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return /^[a-z]/.test(plain) ? plain : `ic_${plain || "image"}`;
}

const opacity = (value: string | null): number => {
  if (!value) return 1;
  const number = value.trim().endsWith("%") ? Number.parseFloat(value) / 100 : Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 1;
};

/** The element and everything around it, the outermost first. */
const chainOf = (tag: Tag): Tag[] => (tag.parent ? [...chainOf(tag.parent), tag] : [tag]);

/** How much an outline is pulled in one direction and in the other, and which way it was turned before the longer pull. */
function stretchOf([a, b, c, d]: Matrix): { long: number; short: number; turn: number } {
  const [e, f, g, h] = [(a + d) / 2, (a - d) / 2, (b + c) / 2, (b - c) / 2];
  const [q, r] = [Math.hypot(e, h), Math.hypot(f, g)];
  return { long: q + r, short: Math.abs(q - r), turn: (Math.atan2(g, f) + Math.atan2(h, e)) / 2 };
}
const isEven = (matrix: Matrix) => {
  const { long, short } = stretchOf(matrix);
  return short > long * 0.99;
};

const covers = (one: ViewBox, other: ViewBox, hair: number) =>
  one.x <= other.x + hair && one.y <= other.y + hair && one.x + one.width >= other.x + other.width - hair && one.y + one.height >= other.y + other.height - hair;

/** Whether any two of these lie on top of each other. With very many of them the answer is yes. */
function overlap(boxes: readonly ViewBox[], hair: number): boolean {
  if (boxes.length > 800) return true;
  return boxes.some((one, index) => boxes.slice(index + 1).some((two) => one.x + one.width > two.x + hair && two.x + two.width > one.x + hair && one.y + one.height > two.y + hair && two.y + two.height > one.y + hair));
}

/** The room a shape takes with its stroke, the tips of sharp corners included. */
function roomOf(shape: DrawnShape): ViewBox | null {
  const box = outlineBox(cubicsOf(shape));
  const sharp = /^(?:round|bevel)$/.test(inherited(shape.tag, "stroke-linejoin") ?? "") ? 1.42 : Number(inherited(shape.tag, "stroke-miterlimit") ?? 4) || 4;
  return box && wider(box, (shape.strokeWidth / 2) * sharp);
}

/** An element with one attribute per line, as Android Studio writes it. */
function element(name: string, attributes: readonly string[], children: readonly string[] = []): string[] {
  const lines = [`<${name}`, ...attributes.map((one) => `    ${one}`)];
  const last = lines.length - 1;
  if (!children.length) return [...lines.slice(0, last), `${lines[last]}/>`];
  return [...lines.slice(0, last), `${lines[last]}>`, ...children.map((line) => `  ${line}`), `</${name}>`];
}

/** A round gradient that was pulled long. A group with a turn and a scale around its middle does the same. */
type Oval = { x: number; y: number; turn: number; sx: number; sy: number };
type Paint = { alpha: number; color?: string; gradient?: string[]; oval?: Oval };
type Drawable = { shape: DrawnShape; fill: Paint | null; stroke: Paint | null; layers: Tag[]; clips: string[] };

export function toVectorDrawable(source: string): AndroidResult {
  const drawing = readDrawing(source);
  if (!drawing) throw new Error("Fix the markup first: it is not valid SVG.");
  const { markup, area, size } = drawing;
  const lost = new Set<Loss>();
  if (drawing.foreign) lost.add("text");
  if (drawing.placed) lost.add("placed");
  if (traitsOf(source).moving) lost.add("motion");
  if (markup.rules?.missed) lost.add("rules");

  const large = Math.max(area.width, area.height);
  // Three decimals are plenty for an icon of 24 units. A drawing that is one unit wide needs more for the same.
  const digits = Math.max(3, Math.ceil(3 - Math.log10(large / 24)));
  const hair = large * 1e-4;
  const n = (value: number) => num(value, digits);

  const byId = new Map(markup.tags.flatMap((tag) => (attribute(tag, "id") ? [[attribute(tag, "id") as string, tag] as const] : [])).reverse());
  /** The value of a property with its variables read. */
  const solved = (tag: Tag, value: string | null): string | null => {
    let text = value;
    for (let round = 0; text?.includes("var(") && round < 9; round += 1) text = text.replace(/var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\([^()]*\))*))?\)/, (_, name: string, otherwise = "") => inherited(tag, name) ?? otherwise);
    return text;
  };
  const linked = (value: string | null) => {
    const link = /^\s*url\(\s*["']?#([^"')]+?)["']?\s*\)\s*(.*)$/.exec(value ?? "");
    return link && { target: byId.get(link[1]), otherwise: link[2] };
  };

  const data = (segments: readonly Segment[], matrix: Matrix): string => {
    let out = "";
    for (const { kind, points } of toCubics(segments)) out += kind + points.map((point) => apply(matrix, point.x, point.y)).map(({ x, y }) => `${n(x)},${n(y)}`).join(" ");
    // Android's tools cannot store a longer text.
    if (out.length > 32767) lost.add("long");
    return out;
  };

  /** #rrggbb or #rrggbbaa. What only the page around a picture knows becomes black. */
  const colorOf = (tag: Tag, text: string): string => {
    const own = (/^currentcolor$/i.test(text) ? (solved(tag, inherited(tag, "color")) ?? "#000") : text).trim();
    if (own === "transparent") return "#00000000";
    const found = normalizeColor(own);
    if (!found && !/^currentcolor$/i.test(own)) lost.add("colours");
    return found ?? "#000000";
  };

  const gradientOf = (tag: Tag, shape: DrawnShape, stroke: boolean): Omit<Paint, "alpha"> | null => {
    const chain = [tag];
    for (let next: Tag | undefined = tag; next && chain.length < 9; ) {
      const href: string | null = attribute(next, "href") ?? attribute(next, "xlink:href");
      next = href?.trim().startsWith("#") ? byId.get(href.trim().slice(1)) : undefined;
      if (next) chain.push(next);
    }
    const own = (name: string) => chain.map((one) => attribute(one, name)?.trim()).find(Boolean) ?? null;
    let reached = 0;
    const stops = (chain.find((one) => one.children.some((child) => localName(child) === "stop"))?.children ?? []).flatMap((stop) => {
      if (localName(stop) !== "stop") return [];
      const offset = attribute(stop, "offset")?.trim() ?? "0";
      reached = Math.max(reached, Math.min(1, offset.endsWith("%") ? Number.parseFloat(offset) / 100 : Number(offset) || 0));
      return [{ offset: reached, color: argb(colorOf(stop, solved(stop, property(stop, "stop-color")) || "#000"), opacity(property(stop, "stop-opacity"))) }];
    });
    if (!stops.length) return null;
    const last = { color: stops[stops.length - 1].color };
    if (stops.length === 1) return last;

    const user = own("gradientUnits") === "userSpaceOnUse";
    const box = outlineBox(toCubics(shape.segments));
    // A line has no room that a gradient could be measured in. Browsers do not paint it at all.
    if (!user && !(box && box.width > 0 && box.height > 0)) return null;
    const at = (name: string, fallback: string) => {
      const text = own(name) ?? fallback;
      return (user ? lengthOf(tag, name, text) : text.endsWith("%") ? Number.parseFloat(text) / 100 : Number(text)) || 0;
    };
    const units = user || !box ? shape.matrix : multiply(shape.matrix, [box.width, 0, 0, box.height, box.x, box.y]);
    const around = multiply(units, parseTransform(own("gradientTransform")) ?? IDENTITY);
    const mode = { reflect: "mirror", repeat: "repeat" }[own("spreadMethod") ?? ""];
    const items = stops.map(({ offset, color }) => `  <item android:offset="${num(offset, 4)}" android:color="${color}"/>`);
    const write = (type: string, places: Record<string, number>) => {
      const lines = Object.entries(places).map(([name, value]) => ` android:${name}="${n(value)}"`);
      return [`<gradient android:type="${type}"${lines.join("")}${mode ? ` android:tileMode="${mode}"` : ""}>`, ...items, "</gradient>"];
    };

    if (localName(tag) === "radialGradient") {
      const [cx, cy, r] = [at("cx", "50%"), at("cy", "50%"), at("r", "50%")];
      if (own("fr") || (own("fx") !== null && Math.abs(at("fx", "0") - cx) > r / 200) || (own("fy") !== null && Math.abs(at("fy", "0") - cy) > r / 200)) lost.add("gradients");
      const { long, short, turn } = stretchOf(around);
      if (!(r * long > 0)) return last;
      const middle = apply(around, cx, cy);
      if (short > long * 0.995) return { gradient: write("radial", { centerX: middle.x, centerY: middle.y, gradientRadius: r * long }) };
      // Strokes would be pulled long with the group.
      if (stroke || short < long * 1e-3) {
        lost.add("gradients");
        return { gradient: write("radial", { centerX: middle.x, centerY: middle.y, gradientRadius: r * scaleOf(around) || r * long }) };
      }
      let degrees = ((((turn * 180) / Math.PI) % 180) + 180) % 180;
      const upright = degrees > 45 && degrees < 135;
      if (upright) degrees -= 90;
      else if (degrees >= 135) degrees -= 180;
      const oval = { ...middle, turn: Math.abs(degrees) < 1e-3 ? 0 : degrees, sx: upright ? short / long : 1, sy: upright ? 1 : short / long };
      return { gradient: write("radial", { centerX: middle.x, centerY: middle.y, gradientRadius: r * long }), oval };
    }
    const [x1, y1, x2, y2] = [at("x1", "0%"), at("y1", "0%"), at("x2", "100%"), at("y2", "0%")];
    const [from, to] = [apply(around, x1, y1), apply(around, x2, y2)];
    // Where a gradient is pulled long, its bands no longer stand at right angles to its direction. Android's always do,
    // so the end moves along its band to where they are.
    const band = apply([around[0], around[1], around[2], around[3], 0, 0], y1 - y2, x2 - x1);
    const wide = band.x ** 2 + band.y ** 2;
    if (!wide) return last;
    const along = ((to.x - from.x) * band.x + (to.y - from.y) * band.y) / wide;
    return { gradient: write("linear", { startX: from.x, startY: from.y, endX: to.x - band.x * along, endY: to.y - band.y * along }) };
  };

  const paintOf = (shape: DrawnShape, said: string | null, alpha: number, stroke: boolean): Paint | null => {
    if (alpha === 0) return null;
    const value = solved(shape.tag, said);
    const link = linked(value);
    let text = value?.trim() || (stroke ? "none" : "#000");
    if (link) {
      const kind = link.target ? localName(link.target) : "";
      if (kind === "pattern") lost.add("patterns");
      const found = link.target && /Gradient$/.test(kind) ? gradientOf(link.target, shape, stroke) : null;
      if (found) return { ...found, alpha };
      text = (kind !== "pattern" && link.otherwise) || "none";
    }
    if (text === "none" || text === "transparent") return null;
    return { color: argb(colorOf(shape.tag, text), 1), alpha };
  };

  /** What a clip path lets through. Null when Android has no way to say it. */
  const clipOf = (tag: Tag): { data: string; whole: ViewBox | null } | null | undefined => {
    const said = property(tag, "clip-path");
    if (!said || said === "none") return undefined;
    const link = linked(said);
    if (!link) return null;
    const clip = link.target;
    if (!clip || localName(clip) !== "clipPath") return undefined;
    let matrix = placeOf(tag);
    if (attribute(clip, "clipPathUnits") === "objectBoundingBox") {
      const own = drawing.shapes.find((shape) => shape.tag === tag);
      const box = own && outlineBox(toCubics(own.segments));
      if (!box) return null;
      matrix = multiply(matrix, [box.width, 0, 0, box.height, box.x, box.y]);
    }
    matrix = multiply(matrix, parseTransform(attribute(clip, "transform")) ?? IDENTITY);
    const { shapes, foreign, placed, effects } = shapesIn(markup, clip.children, matrix, true);
    const boxes = shapes.map((shape) => outlineBox(cubicsOf(shape)));
    const several = (shape: DrawnShape) => shape.segments.filter((one) => one.kind === "M").length > 1;
    // One path stands for all of them, so they must not cover each other.
    if (foreign || placed || effects || !shapes.length || property(clip, "clip-path") || shapes.some((shape) => inherited(shape.tag, "clip-rule") === "evenodd" && several(shape))) return null;
    if (overlap(boxes.filter((box) => box !== null), hair)) return null;
    const corners = cubicsOf(shapes[0]).filter((one) => one.kind !== "Z");
    const straight = shapes.length === 1 && shapes[0].kind === "rect" && corners.length <= 5 && corners.every(({ kind, points: [{ x, y }] }, index) => kind !== "C" && (!index || Math.abs(x - corners[index - 1].points[0].x) < hair || Math.abs(y - corners[index - 1].points[0].y) < hair));
    return { data: shapes.map((shape) => data(shape.segments, shape.matrix)).join(""), whole: straight ? boxes[0] : null };
  };
  /** A drawing inside of the drawing cuts off what reaches over its edge. */
  const edgeOf = (tag: Tag): { data: string; whole: ViewBox | null } | undefined => {
    if (localName(tag) !== "svg" || !tag.parent || /^(?:visible|auto)$/.test(property(tag, "overflow") ?? "")) return undefined;
    const box = windowOf(tag);
    if (!box) return undefined;
    const { segments } = parsePath(`M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}z`);
    const matrix = placeOf(tag.parent);
    const upright = Math.abs(matrix[1]) + Math.abs(matrix[2]) < 1e-9;
    return { data: data(segments, matrix), whole: upright ? outlineBox(toCubics(segments).map(({ kind, points }) => ({ kind, points: points.map((point) => apply(matrix, point.x, point.y)) }))) : null };
  };
  const known = new Map<Tag, (ReturnType<typeof clipOf>)[]>();
  const clipsAround = (shape: DrawnShape, chain: readonly Tag[]): string[] =>
    chain.flatMap((tag) => {
      const clips = known.get(tag) ?? [edgeOf(tag), clipOf(tag)];
      known.set(tag, clips);
      return clips;
    }).flatMap((clip) => {
      if (clip === undefined) return [];
      if (clip === null) {
        lost.add("clipping");
        return [];
      }
      // Design programs clip nearly everything to the edge of the drawing, where nothing is cut off.
      const room = roomOf(shape);
      return clip.whole && (covers(clip.whole, area, hair) || (room && covers(clip.whole, room, hair))) ? [] : [clip.data];
    });

  const drawn: Drawable[] = [];
  const looked = new Set<Tag>();
  for (const shape of drawing.shapes) {
    const { tag } = shape;
    const chain = chainOf(tag);
    const layers = chain.filter((one) => opacity(property(one, "opacity")) < 1);
    if (layers.some((one) => opacity(property(one, "opacity")) === 0)) continue;
    const fill = paintOf(shape, shape.fill, opacity(inherited(tag, "fill-opacity")), false);
    const stroke = shape.strokeWidth > 0 ? paintOf(shape, shape.stroke, opacity(inherited(tag, "stroke-opacity")), true) : null;
    if (!fill && !stroke) continue;
    for (const one of chain) {
      if (looked.has(one)) continue;
      looked.add(one);
      if (!/^(?:none)?$/.test(property(one, "filter") ?? "")) lost.add("filters");
      if (linked(property(one, "mask"))?.target) lost.add("masks");
      if (!/^(?:normal)?$/.test(property(one, "mix-blend-mode") ?? "")) lost.add("blending");
    }
    if (/^(?:path|line|poly)/.test(shape.kind) && ["marker", "marker-start", "marker-mid", "marker-end"].some((name) => linked(inherited(tag, name))?.target)) lost.add("markers");
    if (stroke && /[1-9]/.test(inherited(tag, "stroke-dasharray") ?? "")) lost.add("dashes");
    if (stroke && !isEven(shape.matrix) && !/non-scaling-stroke/.test(property(tag, "vector-effect") ?? "")) lost.add("strokes");
    drawn.push({ shape, fill, stroke, layers, clips: clipsAround(shape, chain) });
  }

  // Android can make the finished picture see-through, but no group inside of it: there every path does it by itself.
  let alpha = 1;
  for (let first = drawn[0]?.layers[0]; first && drawn.every(({ layers }) => layers[0] === first); first = drawn[0].layers[0]) {
    alpha *= opacity(property(first, "opacity"));
    for (const one of drawn) one.layers = one.layers.slice(1);
  }
  for (const layer of new Set(drawn.flatMap(({ layers }) => layers))) {
    const inside = drawn.filter(({ layers }) => layers.includes(layer));
    if (inside.some(({ fill, stroke }) => fill && stroke) || overlap(inside.flatMap(({ shape }) => roomOf(shape) ?? []), hair)) lost.add("opacity");
  }

  const write = ({ shape, fill, stroke, layers }: Drawable): string[] => {
    const around = layers.reduce((product, one) => product * opacity(property(one, "opacity")), 1);
    const oval = fill?.oval;
    const turned = oval && multiply(multiply([1, 0, 0, 1, oval.x, oval.y], multiply(parseTransform(`rotate(${oval.turn})`) ?? IDENTITY, [oval.sx, 0, 0, oval.sy, 0, 0])), [1, 0, 0, 1, -oval.x, -oval.y]);
    const back = turned && invert(turned);
    const path = (withFill: Paint | null, withStroke: Paint | null): string[] => {
      const plain = [`android:pathData="${data(shape.segments, withFill && back ? multiply(back, shape.matrix) : shape.matrix)}"`];
      const nested: string[] = [];
      const put = (name: "fill" | "stroke", value: Paint) => {
        if (value.gradient) nested.push(`<aapt:attr name="android:${name}Color">`, ...value.gradient.map((line) => `  ${line}`), "</aapt:attr>");
        else plain.push(`android:${name}Color="${value.color}"`);
        if (value.alpha * around < 1) plain.push(`android:${name}Alpha="${num(value.alpha * around, 3)}"`);
      };
      if (withFill) put("fill", withFill);
      if (withFill && shape.evenOdd) plain.push('android:fillType="evenOdd"');
      if (withStroke) {
        put("stroke", withStroke);
        plain.push(`android:strokeWidth="${n(shape.strokeWidth)}"`);
        const [cap, joint, miter] = ["stroke-linecap", "stroke-linejoin", "stroke-miterlimit"].map((name) => inherited(shape.tag, name));
        if (cap === "round" || cap === "square") plain.push(`android:strokeLineCap="${cap}"`);
        if (joint === "round" || joint === "bevel") plain.push(`android:strokeLineJoin="${joint}"`);
        else if (miter && miter !== "4") plain.push(`android:strokeMiterLimit="${escape(miter)}"`);
      }
      const lines = element("path", plain, nested);
      if (!withFill || !oval || !back) return lines;
      const group = [`android:pivotX="${n(oval.x)}"`, `android:pivotY="${n(oval.y)}"`];
      if (oval.turn) group.push(`android:rotation="${num(oval.turn, 3)}"`);
      group.push(oval.sx === 1 ? `android:scaleY="${num(oval.sy, 5)}"` : `android:scaleX="${num(oval.sx, 5)}"`);
      return element("group", group, lines);
    };
    const under = /^\s*(?:markers\s+)?stroke/.test(inherited(shape.tag, "paint-order") ?? "");
    if (fill && stroke && under) return [...path(null, stroke), ...path(fill, null)];
    return fill && stroke && oval ? [...path(fill, null), ...path(null, stroke)] : path(fill, stroke);
  };

  const body: string[] = [];
  const ground = groundOf(markup.root);
  if (ground) body.push(...element("path", [`android:pathData="M${n(area.x)},${n(area.y)}h${n(area.width)}v${n(area.height)}h${n(-area.width)}z"`, `android:fillColor="${argb(colorOf(markup.root, ground), 1)}"`]));
  for (let at = 0; at < drawn.length; ) {
    const clips = drawn[at].clips.join("|");
    let end = at + 1;
    while (end < drawn.length && drawn[end].clips.join("|") === clips) end += 1;
    const lines = drawn.slice(at, end).flatMap(write);
    if (clips) body.push(...element("group", [], [...drawn[at].clips.flatMap((one) => element("clip-path", [`android:pathData="${one}"`])), ...lines]));
    else body.push(...lines);
    at = end;
  }
  if (!body.length) lost.add("nothing");

  // Android's viewport always begins at zero, and stretches to the size.
  const inner = area.x || area.y ? element("group", [`android:translateX="${n(-area.x)}"`, `android:translateY="${n(-area.y)}"`], body) : body;
  const xml = [
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"`,
    ...(body.some((one) => one.includes("<aapt:")) ? ['    xmlns:aapt="http://schemas.android.com/aapt"'] : []),
    // Android refuses a side of zero.
    `    android:width="${num(size.width, 2 + finerBy(size.width))}dp"`,
    `    android:height="${num(size.height, 2 + finerBy(size.height))}dp"`,
    `    android:viewportWidth="${n(area.width)}"`,
    `    android:viewportHeight="${n(area.height)}"${alpha < 1 ? `\n    android:alpha="${num(alpha, 3)}"` : ""}>`,
    ...inner.map((line) => `  ${line}`),
    "</vector>",
    "",
  ].join("\n");
  return { xml, lost: [...lost] };
}

/** #rrggbbaa as #AARRGGBB, with the alpha only where there is one. */
function argb(color: string, alpha: number): string {
  const own = color.length === 9 ? Number.parseInt(color.slice(7), 16) / 255 : 1;
  const both = Math.round(own * alpha * 255);
  return `#${both < 255 ? both.toString(16).padStart(2, "0") : ""}${color.slice(1, 7)}`.toUpperCase();
}
