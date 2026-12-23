/** Many files as one sheet of <symbol>s, each of them ready for a <use>. */
import { groundOf, rootMatrix } from "./drawing";
import { followText, onlyColour } from "./follow";
import { inSelector, moveIn, plainNames } from "./house";
import { applyChanges, attribute, encodeAttribute, inside, localName, type Markup, readMarkup } from "./markup";
import { finerBy, num, parseLength, parseViewBox } from "./parse";

export type SpriteFile = { name: string; svg: string };
export type SpriteSymbol = {
  id: string;
  name: string;
  /** The file it was made of. */
  svg: string;
  viewBox: string;
  width: number;
  height: number;
  /** What stands in the sheet for it. */
  markup: string;
  /** The colour of the text at which it looks like its file. */
  colour: string;
};
export type SpriteOptions = {
  /** Put in front of every id. */
  prefix: string;
  /** Icons of a single colour follow that of the text. Any other drawing would lose something. */
  currentColor: boolean;
};
export type Sprite = {
  svg: string;
  /** Its opening tag. */
  head: string;
  symbols: SpriteSymbol[];
  /** Files that could not be read, or that say nothing about their size. */
  skipped: string[];
  /** Files with several colours, which keep them although the others follow the text. */
  colourful: string[];
};

/** "Arrow Left.min.svg" becomes "arrow-left". An id that begins with a digit would be hard to use in CSS. */
export function symbolId(name: string, prefix = ""): string {
  const plain = name
    .replace(/\.svg$/i, "")
    .replace(/\.min$/i, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  const whole = prefix + plain;
  return /^[\p{L}_]/u.test(whole) ? whole : `icon-${whole}`.replace(/-+$/, "");
}

/** What the <svg> says about the file or its place in a page. All the rest is the look of its shapes, and goes with them. */
const OF_THE_FILE = /^(?:id|viewBox|width|height|x|y|version|baseProfile|enable-background|zoomAndPan|content(?:Script|Style)Type|transform|tabindex|focusable|xmlns|data-.*|on.*|(?!xml:)[\w.-]+:.*)$/i;
/** Its size and what lies behind it, which only a page can use. */
const PLACE = /^(?:width|height|(?:min|max)-(?:width|height)|margin.*|position|display|enable-background|transform.*)$/i;

/** The attributes that move from the <svg> to its symbol. */
function looksOf({ root }: Markup): string {
  return root.attributes.flatMap(({ name, value }) => {
    if (OF_THE_FILE.test(name)) return [];
    const kept = name === "style" ? value.split(/;(?![^(]*\))/).filter((one) => one.trim() && !PLACE.test(one.slice(0, one.indexOf(":")).trim())).join(";") : value;
    return kept ? [` ${name}="${encodeAttribute(kept)}"`] : [];
  }).join("");
}

/** Rules that count elements, or look at the one before. */
const COUNTS = /:(?:nth|first|last|only)-|[)\]\w*]\s*[+~]\s*[\w.#:*[]/;

/**
 * A <use> copies shapes only. Where the rules of a file count elements, whatever is not copied moves out of the symbol
 * and leaves a <desc> in its place, which every browser copies.
 */
function counted(markup: Markup): { before: string; content: string } {
  const { source, root } = markup;
  const styles = root.children.filter((tag) => localName(tag) === "style");
  if (!COUNTS.test(styles.map((tag) => inside(source, tag).replace(/\{[^{}]*\}/g, "{}")).join())) return { before: "", content: inside(source, root).trim() };
  const paints = /^(?:mask|pattern|marker|symbol|clipPath)$/;
  const gone = root.children.filter((tag) => localName(tag) === "style" || (localName(tag) === "defs" && !tag.children.some((one) => paints.test(localName(one)))));
  const rest = applyChanges(source, gone.map(({ start, end }) => ({ from: start, to: end, text: "<desc/>" })));
  return { before: gone.map(({ start, end }) => source.slice(start, end)).join(""), content: rest.slice(root.open, rest.lastIndexOf("</")).trim() };
}

/** What a page paints and moves about the <svg> itself has to be drawn inside a symbol. */
function drawnIn(markup: Markup, content: string, box: { x: number; y: number; width: number; height: number }): string {
  const { root } = markup;
  const matrix = rootMatrix(root);
  const ground = groundOf(root);
  const exact = 4 + finerBy(box.width, box.height);
  const behind = ground ? `<rect x="${num(box.x, exact)}" y="${num(box.y, exact)}" width="${num(box.width, exact)}" height="${num(box.height, exact)}" fill="${encodeAttribute(ground)}" stroke="none"/>` : "";
  const moved = matrix.every((value, index) => value === [1, 0, 0, 1, 0, 0][index]) ? content : `<g transform="matrix(${matrix.map((value) => num(value, 6)).join(" ")})">${content}</g>`;
  return behind + moved;
}

export function toSprite(files: readonly SpriteFile[], { prefix, currentColor }: SpriteOptions): Sprite {
  const symbols: SpriteSymbol[] = [];
  const skipped: string[] = [];
  const colourful: string[] = [];
  const taken = new Set<string>();
  const spaces = new Map<string, string>();
  for (const { name, svg: written } of files) {
    const svg = plainNames(written);
    const markup = readMarkup(svg);
    const box = markup && parseViewBox(attribute(markup.root, "viewBox"));
    const [w, h] = [parseLength(markup && attribute(markup.root, "width")), parseLength(markup && attribute(markup.root, "height"))];
    if (!markup || (!box && !(w && h))) {
      skipped.push(name);
      continue;
    }
    const base = symbolId(name, prefix);
    let id = base;
    for (let count = 2; taken.has(id); count += 1) id = `${base}-${count}`;
    taken.add(id);

    const colour = onlyColour(markup);
    const follows = currentColor && colour !== null;
    if (currentColor && !follows) colourful.push(name);
    const coloured = follows ? readMarkup(applyChanges(svg, followText(markup))) : markup;
    // Two hyphens never stand in the name of a symbol, so no name inside one can be that of another.
    const ready = coloured && readMarkup(applyChanges(coloured.source, moveIn(coloured, { prefix: `${id}--`, root: "symbol", finds: `#${inSelector(id)}`, id, all: true }).changes));
    if (!ready) {
      skipped.push(name);
      continue;
    }
    for (const one of ready.root.attributes) if (one.name.startsWith("xmlns:") && !spaces.has(one.name)) spaces.set(one.name, one.value);
    const room = box ?? { x: 0, y: 0, width: w ?? 0, height: h ?? 0 };
    const viewBox = [room.x, room.y, room.width, room.height].map((value) => num(value, 4 + finerBy(room.width, room.height))).join(" ");
    const { before, content } = counted(ready);
    const text = `${before}<symbol id="${encodeAttribute(id)}" viewBox="${viewBox}"${looksOf(ready)}>${drawnIn(ready, content, room)}</symbol>`;
    const [width, height] = [w ?? (box && h ? (h * box.width) / box.height : box?.width) ?? 24, h ?? (box && w ? (w * box.height) / box.width : box?.height) ?? 24];
    symbols.push({ id, name, svg: written, viewBox, width, height, markup: text, colour: follows && colour !== "currentcolor" ? colour : "#000000" });
  }
  const used = [...spaces].filter(([name]) => symbols.some((one) => one.markup.includes(`${name.slice(6)}:`)));
  const head = `<svg xmlns="http://www.w3.org/2000/svg"${used.map(([name, value]) => ` ${name}="${encodeAttribute(value)}"`).join("")}>`;
  return { svg: `${head}\n${symbols.map((one) => one.markup).join("\n")}\n</svg>\n`, head, symbols, skipped, colourful };
}

/** One symbol as a picture of its own, drawn through the same <use> a page would write. `whole` has all the others around it, as on a page. */
export function symbolPicture(sprite: Sprite, symbol: SpriteSymbol, { color = symbol.colour, whole = false } = {}): string {
  const [width, height] = [symbol.width, symbol.height].map((value) => num(value, 4 + finerBy(symbol.width, symbol.height)));
  const sheet = whole ? sprite.symbols.map(({ markup }) => markup).join("") : symbol.markup;
  return `${sprite.head.slice(0, -1)} viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" color="${color}">${sheet}<use href="#${encodeAttribute(symbol.id)}"/></svg>`;
}

export type SpriteHome = "file" | "page";

/** Gradients, clipping and filters are found by their id. When the sprite is a file, the browser has to look for that id in there. */
export const hasLinks = (sprite: Sprite): boolean => /url\(\s*["']?#/.test(sprite.svg);

/** What to write in the page to show one of the icons. */
export function usage(symbol: SpriteSymbol, home: SpriteHome, file: string): string {
  const [width, height] = [num(symbol.width, 2), num(symbol.height, 2)];
  return `<svg width="${width}" height="${height}" aria-hidden="true">\n  <use href="${home === "file" ? file : ""}#${symbol.id}" />\n</svg>`;
}

/** The sheet for the page itself: it takes no room, and unlike display: none it keeps gradients working. */
export const forPage = (sprite: Sprite): string => sprite.svg.replace("<svg ", '<svg width="0" height="0" style="position:absolute" aria-hidden="true" ');
