/**
 * Do these icons belong together? Compares the files of a set with what most of them do, names every
 * one that is different, and can bring it into line.
 */
import { normalizeColor } from "./color";
import { boundsOf, type Drawing, readDrawing, sticksOut } from "./drawing";
import { applyChanges, attribute, type Change, changeAttribute, declared, inherited, localName, property, type Tag } from "./markup";
import { scaleOf } from "./matrix";
import { finerBy, num, parseLength, type ViewBox } from "./parse";

export type Trait = "box" | "stroke" | "ends" | "colours" | "size";
export const TRAITS: readonly Trait[] = ["box", "stroke", "ends", "colours", "size"];

export type SetFile = { id: string; name: string; svg: string };

type Reading = {
  id: string;
  drawing: Drawing;
  box: ViewBox;
  /** Stroke widths as they would be on the common box, thickest first. */
  strokes: number[];
  ends: string[];
  colours: string[];
  /** The longest side of what is drawn, as a share of the box. Null when only a browser could measure it. */
  size: number | null;
  /** Something reaches over the edge and is cut off. */
  over: boolean;
};

export type Common = { box: ViewBox; stroke: number | null; ends: string | null; colour: string | null; size: number | null };
export type Finding = {
  trait: Trait;
  id: string;
  /** What this file has and what the others have: "0 0 32 32", "1.5", "round round", "#d9480f", "62" percent, or "over" the edge. */
  is: string;
  should: string;
  /** False when the difference may well be meant, such as a second colour. */
  fixable: boolean;
};
export type SetReport = { common: Common; findings: Finding[]; unread: string[] };

const round = (value: number, digits = 2) => Number(value.toFixed(digits));
const boxText = (box: ViewBox) => [box.x, box.y, box.width, box.height].map((value) => num(value, 2 + finerBy(box.width, box.height))).join(" ");

function most<T>(values: readonly T[], key: (value: T) => string = String): { value: T; count: number } | null {
  const counts = new Map<string, { value: T; count: number }>();
  for (const value of values) {
    const entry = counts.get(key(value));
    if (entry) entry.count += 1;
    else counts.set(key(value), { value, count: 1 });
  }
  return [...counts.values()].reduce<{ value: T; count: number } | null>((best, one) => (best && best.count >= one.count ? best : one), null);
}

const colourOf = (value: string | null): string | null => (value && value.toLowerCase() === "currentcolor" ? "currentColor" : normalizeColor(value ?? ""));

function readFile({ id, svg }: SetFile, measured?: ViewBox): Reading | null {
  const drawing = readDrawing(svg);
  if (!drawing) return null;
  const { box, shapes } = drawing;
  const colours = new Set<string>();
  const ends = new Set<string>();
  for (const { tag, fill, stroke } of shapes) {
    // Shapes that say nothing at all are black.
    for (const colour of [colourOf(fill ?? "#000000"), stroke ? colourOf(stroke) : null]) if (colour) colours.add(colour);
    if (stroke) ends.add(`${inherited(tag, "stroke-linecap") ?? "butt"} ${inherited(tag, "stroke-linejoin") ?? "miter"}`);
  }
  const bounds = measured ?? boundsOf(drawing);
  return {
    id,
    drawing,
    box,
    strokes: shapes.filter((shape) => shape.strokeWidth > 0).map((shape) => shape.strokeWidth / Math.max(box.width, box.height)),
    ends: [...ends],
    colours: [...colours],
    size: bounds && Math.max(bounds.width, bounds.height) / Math.max(box.width, box.height),
    over: sticksOut(box, bounds),
  };
}

/** `measured` holds the painted area of files that only a browser can measure. */
export function checkSet(files: readonly SetFile[], measured: ReadonlyMap<string, ViewBox> = new Map()): SetReport | null {
  const readings: Reading[] = [];
  const unread: string[] = [];
  for (const file of files) {
    const reading = readFile(file, measured.get(file.id));
    if (reading) readings.push(reading);
    else unread.push(file.id);
  }
  const box = most(readings.map((one) => one.box), boxText)?.value;
  if (readings.length < 2 || !box) return null;
  const unit = Math.max(box.width, box.height);
  const widths = most(readings.flatMap((one) => [...new Set(one.strokes.map((width) => round(width * unit)))]))?.value ?? null;
  const ends = most(readings.flatMap((one) => one.ends))?.value ?? null;
  // Pictures with many colours have no common one. It takes more than half of the files.
  const colour = most(readings.flatMap((one) => (one.colours.length === 1 ? one.colours : [])));
  const sizes = readings.flatMap((one) => one.size ?? []).sort((a, b) => a - b);
  const common: Common = {
    box,
    stroke: widths,
    ends,
    colour: colour && colour.count * 2 > readings.length ? colour.value : null,
    size: sizes.length ? round(sizes[Math.floor(sizes.length / 2)], 3) : null,
  };

  const findings: Finding[] = [];
  for (const one of readings) {
    const add = (trait: Trait, is: string, should: string, fixable = true) => findings.push({ trait, id: one.id, is, should, fixable });
    if (boxText(one.box) !== boxText(box)) add("box", boxText(one.box), boxText(box));
    const odd = one.strokes.map((width) => round(width * unit)).find((width) => common.stroke !== null && Math.abs(width - common.stroke) > 0.02);
    if (odd !== undefined && common.stroke !== null) add("stroke", num(odd, 2), num(common.stroke, 2));
    const other = one.ends.find((value) => value !== common.ends);
    if (other && common.ends) add("ends", other, common.ends);
    if (common.colour && one.colours.length && !(one.colours.length === 1 && one.colours[0] === common.colour)) add("colours", one.colours.join(", "), common.colour, one.colours.length === 1);
    if (common.size && one.size && (one.over || one.size < common.size * 0.85 || one.size > common.size * 1.15)) add("size", one.over ? "over" : `${Math.round(one.size * 100)}`, `${Math.round(common.size * 100)}`);
  }
  return { common, findings, unread };
}

// ---------------------------------------------------------------------------------------------
// Bringing one file into line

const HEAD = new Set(["title", "desc", "metadata", "style"]);

/** Puts everything that is drawn into a group that moves and scales it, and gives the file another viewBox. */
function place(drawing: Drawing, scale: number, x: number, y: number, box: ViewBox): string {
  const { markup } = drawing;
  const { root, source } = markup;
  const changes: Change[] = [...changeAttribute(root, "viewBox", boxText(box))];
  for (const [name, side] of [["width", box.width], ["height", box.height]] as const) {
    // A size of its own stays in step with the new viewBox.
    if (parseLength(attribute(root, name)) !== null) changes.push(...changeAttribute(root, name, num(side, 2 + finerBy(side))));
  }
  const drawn = root.children.filter((tag) => !HEAD.has(localName(tag)));
  if (drawn.length) {
    const exact = 4 + finerBy(box.width, box.height);
    const move = x || y ? `translate(${num(x, exact)} ${num(y, exact)})` : "";
    const size = scale !== 1 ? `scale(${num(scale, 6)})` : "";
    const [from, to] = [drawn[0].start, drawn[drawn.length - 1].end];
    changes.push({ from, to: from, text: `<g transform="${[move, size].filter(Boolean).join(" ")}">` }, { from: to, to, text: "</g>" });
  }
  return applyChanges(source, changes);
}

/** The element that says something for this one: itself or the nearest around it. */
function speaker(tag: Tag, name: string): Tag | null {
  for (let one: Tag | null = tag; one; one = one.parent) if (property(one, name) !== null) return one;
  return null;
}

/** Sets a property where it is written now: in the style="…", or as an attribute. Against a rule of the file only a style wins. */
function say(tag: Tag, name: string, value: string): Change[] {
  const style = attribute(tag, "style");
  const rule = tag.look?.get(name);
  if (declared(style, name) === null && rule) return changeAttribute(tag, "style", [style?.trim().replace(/;$/, ""), `${name}:${value}${rule.important ? "!important" : ""}`].filter(Boolean).join(";"));
  if (declared(style, name) === null) return changeAttribute(tag, name, value);
  return changeAttribute(tag, "style", (style ?? "").replace(new RegExp(`(^|;)(\\s*${name}\\s*:\\s*)[^;]*`, "i"), (_, lead: string, before: string) => `${lead}${before}${value}`));
}

/** Gives a property to every shape that `wants` one, as far out as they agree on it. */
function sayAll(drawing: Drawing, name: string, wants: (shape: Drawing["shapes"][number]) => string | null): string {
  const { markup, shapes } = drawing;
  const groups = new Map<Tag, { tag: Tag; value: string }[]>();
  for (const shape of shapes) {
    const value = wants(shape);
    if (value === null) continue;
    const at = speaker(shape.tag, name) ?? markup.root;
    groups.set(at, [...(groups.get(at) ?? []), { tag: shape.tag, value }]);
  }
  const changes: Change[] = [];
  for (const [at, members] of groups) {
    if (members.every((one) => one.value === members[0].value)) changes.push(...say(at, name, members[0].value));
    else for (const { tag, value } of members) changes.push(...say(tag, name, value));
  }
  return applyChanges(markup.source, changes);
}

const reread = (svg: string): Drawing => {
  const drawing = readDrawing(svg);
  if (!drawing) throw new Error("Fix the markup first: it is not valid SVG.");
  return drawing;
};

const setStroke = (svg: string, width: number): string => sayAll(reread(svg), "stroke-width", (shape) => (shape.strokeWidth > 0 ? num(width / scaleOf(shape.matrix), 4) : null));

/** One file with the chosen traits of the others. What it already has in common with them stays. */
export function matchFile(svg: string, common: Common, traits: readonly Trait[], measured?: ViewBox): string {
  let next = svg;
  const drawing = reread(svg);
  const { box } = common;
  const unit = Math.max(box.width, box.height);
  const reading = readFile({ id: "", name: "", svg }, measured);
  // Scaling changes how thick a line is. Lines that were right before have to be right afterwards.
  const kept = reading?.strokes.length && reading.strokes.every((width) => Math.abs(width * unit - (common.stroke ?? 0)) <= 0.02);
  const boxed = traits.includes("box") && boxText(drawing.box) !== boxText(box);
  const target = boxed ? box : drawing.box;
  const bounds = measured ?? boundsOf(drawing);
  if (traits.includes("size") && common.size && bounds) {
    const side = Math.max(bounds.width, bounds.height);
    const wanted = common.size * Math.max(target.width, target.height);
    // The outline grows, its line does not: the room it may take is what the line leaves.
    const line = (drawing.shapes.find((shape) => shape.strokeWidth > 0)?.strokeWidth ?? 0) * (drawing.shapes.every((shape) => shape.strokeWidth > 0) ? 1 : 0);
    const after = line && common.stroke ? (common.stroke / unit) * Math.max(target.width, target.height) : 0;
    const scale = after && side > line ? (wanted - after) / (side - line) : wanted / side;
    next = place(drawing, scale, target.x + target.width / 2 - (bounds.x + bounds.width / 2) * scale, target.y + target.height / 2 - (bounds.y + bounds.height / 2) * scale, target);
  } else if (boxed) {
    const from = drawing.box;
    const scale = Math.min(box.width / from.width, box.height / from.height);
    next = place(drawing, scale, box.x + (box.width - from.width * scale) / 2 - from.x * scale, box.y + (box.height - from.height * scale) / 2 - from.y * scale, box);
  }
  if (common.stroke !== null && (traits.includes("stroke") || (kept && next !== svg))) next = setStroke(next, (common.stroke / unit) * Math.max(target.width, target.height));
  if (traits.includes("ends") && common.ends) {
    const [cap, joint] = common.ends.split(" ");
    next = sayAll(reread(next), "stroke-linecap", (shape) => (shape.stroke ? cap : null));
    next = sayAll(reread(next), "stroke-linejoin", (shape) => (shape.stroke ? joint : null));
  }
  if (traits.includes("colours") && common.colour && reading?.colours.length === 1) {
    const colour = common.colour;
    next = sayAll(reread(next), "fill", (shape) => (shape.fill === "none" ? null : colour));
    next = sayAll(reread(next), "stroke", (shape) => (shape.stroke ? colour : null));
  }
  return next;
}
