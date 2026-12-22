/** Android's VectorDrawable: the same outlines in another format, with a much smaller vocabulary. */
import { normalizeColor } from "./color";
import { readDrawing } from "./drawing";
import { attribute, inherited, localName, property, type Tag } from "./markup";
import { apply, type Matrix, multiply, parseTransform } from "./matrix";
import { num, parseLength } from "./parse";
import { hintsOf } from "./optimize";
import { toCubics } from "./path";

export type AndroidResult = {
  xml: string;
  /** What Android's format has no place for. Each one is a name from LOSSES. */
  lost: Loss[];
};
export type Loss = "text" | "motion" | "clipping" | "filters" | "patterns" | "dashes" | "colours" | "nothing";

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

/** Group opacity has no counterpart, so it is multiplied into everything below. */
function opacityAround(tag: Tag): number {
  let product = 1;
  for (let one: Tag | null = tag; one; one = one.parent) product *= opacity(property(one, "opacity"));
  return product;
}

/** The outline with every transformation worked in. */
function data(shape: { segments: Parameters<typeof toCubics>[0]; matrix: Matrix }, digits: number): string {
  let out = "";
  for (const { kind, points } of toCubics(shape.segments)) out += kind + points.map((point) => apply(shape.matrix, point.x, point.y)).map(({ x, y }) => `${num(x, digits)},${num(y, digits)}`).join(" ");
  return out;
}

type Stops = { offset: number; color: string }[];

/** A fill or stroke as Android writes it: a colour, a gradient, or null for nothing. */
type Paint = { alpha: number } & ({ color: string } | { gradient: string[] });

export function toVectorDrawable(source: string, digits = 3): AndroidResult {
  const drawing = readDrawing(source);
  if (!drawing) throw new Error("Fix the markup first: it is not valid SVG.");
  const { markup, box, shapes } = drawing;
  const lost = new Set<Loss>();
  if (drawing.skipped) lost.add("text");
  if (hintsOf(source).moving) lost.add("motion");
  const byId = new Map(markup.tags.flatMap((tag) => (attribute(tag, "id") ? [[attribute(tag, "id") as string, tag] as const] : [])));

  const follow = (tag: Tag): Tag[] => {
    const chain = [tag];
    for (let next: Tag | undefined = tag; next && chain.length < 9; ) {
      const href: string | null = attribute(next, "href") ?? attribute(next, "xlink:href");
      next = href?.startsWith("#") ? byId.get(href.slice(1)) : undefined;
      if (next) chain.push(next);
    }
    return chain;
  };

  const gradient = (tag: Tag, matrix: Matrix, bounds: { x: number; y: number; width: number; height: number }): string[] | null => {
    const chain = follow(tag);
    const own = (name: string) => chain.map((one) => attribute(one, name)).find((value) => value !== null) ?? null;
    const stops: Stops = (chain.find((one) => one.children.some((child) => localName(child) === "stop"))?.children ?? []).flatMap((stop) => {
      if (localName(stop) !== "stop") return [];
      const text = property(stop, "stop-color") ?? "#000";
      const color = normalizeColor(text) ?? (text === "transparent" ? "#00000000" : "#000000");
      const offset = attribute(stop, "offset") ?? "0";
      return [{ offset: Math.min(1, Math.max(0, offset.endsWith("%") ? Number.parseFloat(offset) / 100 : Number(offset) || 0)), color: argb(color, opacity(property(stop, "stop-opacity"))) }];
    });
    if (!stops.length) return null;
    const user = own("gradientUnits") === "userSpaceOnUse";
    const share = (name: string, fallback: string, whole: number) => {
      const text = own(name) ?? fallback;
      return text.endsWith("%") ? (Number.parseFloat(text) / 100) * (user ? whole : 1) : (parseLength(text) ?? Number(text) ?? 0);
    };
    const local = parseTransform(own("gradientTransform")) ?? [1, 0, 0, 1, 0, 0];
    const around = user ? multiply(matrix, local) : multiply(multiply(matrix, [bounds.width, 0, 0, bounds.height, bounds.x, bounds.y]), local);
    const place = (x: number, y: number) => apply(around, x, y);
    const lines = [`android:type="${localName(tag) === "radialGradient" ? "radial" : "linear"}"`];
    if (localName(tag) === "radialGradient") {
      const center = place(share("cx", "50%", box.width), share("cy", "50%", box.height));
      const edge = apply([around[0], around[1], around[2], around[3], 0, 0], share("r", "50%", box.width), 0);
      lines.push(`android:centerX="${num(center.x, digits)}"`, `android:centerY="${num(center.y, digits)}"`, `android:gradientRadius="${num(Math.hypot(edge.x, edge.y), digits)}"`);
    } else {
      const [from, to] = [place(share("x1", "0%", box.width), share("y1", "0%", box.height)), place(share("x2", "100%", box.width), share("y2", "0%", box.height))];
      lines.push(`android:startX="${num(from.x, digits)}"`, `android:startY="${num(from.y, digits)}"`, `android:endX="${num(to.x, digits)}"`, `android:endY="${num(to.y, digits)}"`);
    }
    return [`<gradient ${lines.join(" ")}>`, ...stops.map(({ offset, color }) => `  <item android:offset="${num(offset, 4)}" android:color="${color}"/>`), "</gradient>"];
  };

  const paint = (tag: Tag, value: string | null, fallback: string | null, alpha: number, matrix: Matrix, bounds: { x: number; y: number; width: number; height: number }): Paint | null => {
    const text = value ?? fallback;
    if (!text || text === "none" || text === "transparent") return null;
    const link = /^url\(\s*["']?#([^"')]+)/.exec(text);
    if (link) {
      const target = byId.get(link[1]);
      if (target && /Gradient$/.test(localName(target))) {
        const found = gradient(target, matrix, bounds);
        if (found) return { gradient: found, alpha };
      }
      lost.add("patterns");
      return null;
    }
    const color = text.toLowerCase() === "currentcolor" ? (normalizeColor(inherited(tag, "color") ?? "") ?? "#000000") : normalizeColor(text);
    if (!color) lost.add("colours");
    return { color: argb(color ?? "#000000", 1), alpha };
  };

  const body: string[] = [];
  for (const shape of shapes) {
    const { tag } = shape;
    const points = toCubics(shape.segments).flatMap((one) => one.points);
    const [xs, ys] = [points.map((point) => point.x), points.map((point) => point.y)];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const bounds = { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    const around = opacityAround(tag);
    const fill = paint(tag, shape.fill, "#000000", around * opacity(inherited(tag, "fill-opacity")), shape.matrix, bounds);
    const stroke = shape.strokeWidth > 0 ? paint(tag, shape.stroke, null, around * opacity(inherited(tag, "stroke-opacity")), shape.matrix, bounds) : null;
    if (!fill && !stroke) continue;
    const dashes = inherited(tag, "stroke-dasharray");
    if (stroke && dashes && dashes !== "none") lost.add("dashes");
    const plain = [`android:pathData="${data(shape, digits)}"`];
    const nested: string[] = [];
    const put = (name: "fill" | "stroke", value: Paint) => {
      if ("gradient" in value) nested.push(`<aapt:attr name="android:${name}Color">`, ...value.gradient.map((line) => `  ${line}`), "</aapt:attr>");
      else plain.push(`android:${name}Color="${value.color}"`);
      if (value.alpha < 1) plain.push(`android:${name}Alpha="${num(value.alpha, 3)}"`);
    };
    if (fill) put("fill", fill);
    if (fill && shape.evenOdd) plain.push('android:fillType="evenOdd"');
    if (stroke) {
      put("stroke", stroke);
      plain.push(`android:strokeWidth="${num(shape.strokeWidth, digits)}"`);
      const [cap, joint, miter] = [inherited(tag, "stroke-linecap"), inherited(tag, "stroke-linejoin"), inherited(tag, "stroke-miterlimit")];
      if (cap === "round" || cap === "square") plain.push(`android:strokeLineCap="${cap}"`);
      if (joint === "round" || joint === "bevel") plain.push(`android:strokeLineJoin="${joint}"`);
      else if (miter && miter !== "4") plain.push(`android:strokeMiterLimit="${escape(miter)}"`);
    }
    body.push(nested.length ? `  <path\n${plain.map((one) => `      ${one}`).join("\n")}>\n${nested.map((line) => `    ${line}`).join("\n")}\n  </path>` : `  <path\n${plain.map((one) => `      ${one}`).join("\n")}/>`);
  }
  if (drawing.effects) {
    if (markup.tags.some((tag) => /url\(/.test(property(tag, "filter") ?? ""))) lost.add("filters");
    if (markup.tags.some((tag) => /url\(/.test(`${property(tag, "mask") ?? ""}${property(tag, "clip-path") ?? ""}`))) lost.add("clipping");
  }
  if (!body.length) lost.add("nothing");

  // The size in dp is the size the file asks for, or its viewBox.
  const width = parseLength(attribute(markup.root, "width")) ?? box.width;
  const height = parseLength(attribute(markup.root, "height")) ?? (width * box.height) / box.width;
  const aapt = body.some((one) => one.includes("aapt:")) ? '\n    xmlns:aapt="http://schemas.android.com/aapt"' : "";
  // Android's viewport always begins at zero.
  const inner = box.x || box.y ? [`  <group\n      android:translateX="${num(-box.x, digits)}"\n      android:translateY="${num(-box.y, digits)}">`, ...body.map((one) => one.replace(/^/gm, "  ")), "  </group>"] : body;
  const xml = [
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"${aapt}`,
    `    android:width="${num(width, 2)}dp"`,
    `    android:height="${num(height, 2)}dp"`,
    `    android:viewportWidth="${num(box.width, digits)}"`,
    `    android:viewportHeight="${num(box.height, digits)}">`,
    ...inner,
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
