/** Which colours a drawing is painted with, and how it takes that of the text around it. */
import { cssToCurrent, normalizeColor } from "./color";
import { attribute, type Change, changeAttribute, declared, inherited, inside, localName, type Markup, property, type Tag } from "./markup";

const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text"]);
const PICTURES = new Set(["image", "foreignObject", "feImage", "feFlood"]);
const within = (tag: Tag | null, names: readonly string[]): boolean => tag !== null && (names.includes(localName(tag)) || within(tag.parent, names));
const isHidden = (tag: Tag | null): boolean => tag !== null && (property(tag, "display") === "none" || isHidden(tag.parent));

/** These are drawn only where something refers to them. */
const LATER = new Set(["defs", "linearGradient", "radialGradient", "pattern", "marker", "symbol", "filter", "mask", "clipPath", "metadata"]);

/**
 * The elements a picture gets its colours from: everything that is drawn, and what that refers to. Hidden layers and
 * gradients that nobody uses have none in it, and in a mask white and black only say how much shows.
 */
export function inThePicture({ tags, root }: Markup): ReadonlySet<number> {
  const byId = new Map(tags.map((tag) => [attribute(tag, "id") ?? "", tag] as const).reverse());
  const found = new Set<number>();
  const visit = (tag: Tag | undefined) => {
    if (!tag || found.has(tag.index)) return;
    found.add(tag.index);
    for (const { name, value } of tag.attributes) if (/(?:^|:)href$/.test(name) && value.trim().startsWith("#")) visit(byId.get(value.trim().slice(1)));
    for (const paint of ["fill", "stroke", "filter", "marker", "marker-start", "marker-mid", "marker-end"]) visit(byId.get(/url\(\s*["']?#([^"')]+?)["']?\s*\)/.exec(property(tag, paint) ?? "")?.[1] ?? "-"));
    for (const child of tag.children) if (!LATER.has(localName(child)) && property(child, "display") !== "none") visit(child);
  };
  visit(root);
  // The style sheet counts wherever it stands. A collection of symbols shows nothing by itself: there everything counts.
  const drawn = tags.some((tag) => found.has(tag.index) && (SHAPES.has(localName(tag)) || PICTURES.has(localName(tag))));
  for (const tag of tags) if (localName(tag) === "style" || (!drawn && !within(tag, ["mask", "clipPath"]))) found.add(tag.index);
  return found;
}

/** The one colour that paints everything, so that nothing is lost when the drawing takes another one. Null when there are several. */
export function onlyColour(markup: Markup): string | null {
  const colours = new Set<string>();
  let more = false;
  const take = (tag: Tag, value: string | null) => {
    const paint = value === null || !/^currentcolor$/i.test(value) ? value : (inherited(tag, "color") ?? "currentColor");
    if (paint === null || /^(?:none|transparent)$/i.test(paint)) return;
    const colour = /^currentcolor$/i.test(paint) ? paint.toLowerCase() : normalizeColor(paint);
    // Gradients and patterns, a colour from the page, or one that lets the ground shine through.
    if (colour === null || colour.length === 9) more = true;
    else colours.add(colour);
  };
  // What a shape in <defs> does not say itself it hears from the <use> that shows it.
  const uses = markup.tags.filter((tag) => localName(tag) === "use");
  for (const tag of markup.tags) {
    const name = localName(tag);
    if (name === "style" && /@keyframes/.test(inside(markup.source, tag))) more = true;
    if (/^(?:animate|set|animateColor)$/.test(name) && /^(?:fill|stroke|color)$/.test(attribute(tag, "attributeName") ?? "")) more = true;
    if (within(tag, ["mask", "clipPath"]) || isHidden(tag)) continue;
    if (PICTURES.has(name)) more = true;
    if (!SHAPES.has(name)) continue;
    const later = uses.length > 0 && within(tag, ["defs", "symbol"]);
    const fill = inherited(tag, "fill");
    if (fill === null && later) for (const use of uses) take(use, inherited(use, "fill") ?? "#000000");
    else if (name !== "line") take(tag, fill ?? "#000000");
    take(tag, inherited(tag, "stroke"));
  }
  if (uses.length) for (const use of uses) take(use, inherited(use, "stroke"));
  return more || colours.size > 1 ? null : ([...colours][0] ?? "currentcolor");
}

/**
 * The changes after which every fill and stroke that sets a colour follows the text. In a mask, white and black say
 * how much shows. They are no colours of the picture and stay as they are, wherever they come from.
 */
export function followText(markup: Markup): Change[] {
  const changes: Change[] = [];
  // Shapes that say nothing are black. They follow the text once the root says so.
  const silent = markup.tags.some((tag) => SHAPES.has(localName(tag)) && localName(tag) !== "line" && !within(tag, ["mask", "clipPath"]) && inherited(tag, "fill") === null);
  for (const tag of markup.tags) {
    const name = localName(tag);
    const style = attribute(tag, "style");
    if (name === "style") {
      const text = inside(markup.source, tag);
      const next = cssToCurrent(text);
      if (next !== text) changes.push({ from: tag.open, to: tag.open + text.length, text: next });
    } else if (within(tag, ["mask"])) {
      const kept: string[] = [];
      for (const paint of ["fill", "stroke", "color"]) {
        const said = tag.look?.get(paint);
        if (said && declared(style, paint) === null) kept.push(`${paint}:${said.value}${said.important ? "!important" : ""}`);
        else if (name === "mask" && property(tag, paint) === null) {
          const value = inherited(tag, paint) ?? (paint === "fill" ? "#000" : null);
          if (value) changes.push(...changeAttribute(tag, paint, value));
        }
      }
      if (kept.length) changes.push(...changeAttribute(tag, "style", [style?.trim().replace(/;$/, ""), ...kept].filter(Boolean).join(";")));
    } else {
      for (const paint of ["fill", "stroke", "color"]) {
        const colour = normalizeColor(attribute(tag, paint) ?? "");
        if (!colour) continue;
        changes.push(...changeAttribute(tag, paint, "currentColor"));
        if (colour.length === 9 && paint !== "color" && attribute(tag, `${paint}-opacity`) === null) changes.push(...changeAttribute(tag, `${paint}-opacity`, String(Number((Number.parseInt(colour.slice(7), 16) / 255).toFixed(2)))));
      }
      const next = style && cssToCurrent(style);
      if (next && next !== style) changes.push(...changeAttribute(tag, "style", next));
      if (silent && !tag.parent && property(tag, "fill") === null) changes.push(...changeAttribute(tag, "fill", "currentColor"));
    }
  }
  return changes;
}
