/** Many files as one sheet of <symbol>s, each of them ready for a <use>. */
import { cssToCurrent, normalizeColor } from "./color";
import { applyChanges, attribute, type Change, changeAttribute, encodeAttribute, inside, localName, type Markup, readMarkup, type Tag } from "./markup";
import { num, parseLength, parseViewBox } from "./parse";

export type SpriteFile = { name: string; svg: string };
export type SpriteSymbol = { id: string; name: string; viewBox: string; width: number; height: number; markup: string };
export type SpriteOptions = {
  /** Put in front of every id. */
  prefix: string;
  /** Single coloured fills and strokes follow the colour of the text. */
  currentColor: boolean;
};
export type Sprite = {
  svg: string;
  /** Its opening tag. */
  head: string;
  symbols: SpriteSymbol[];
  /** Files that could not be read, or that say nothing about their size. */
  skipped: string[];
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

const PRESENTATION = /^(?:fill|stroke|color|opacity|font|text-anchor|clip-rule|paint-order|vector-effect|visibility|letter-spacing|word-spacing|style|class|role$|aria-|preserveAspectRatio$|xml:space$)/;

/** Rules for "path" or "g" would reach into every symbol of the sheet. They stay in their own. */
const atHome = (selector: string, own: string): string =>
  /^\s*@/.test(selector)
    ? selector
    : selector.replace(/[^,]+/g, (one) => one.replace(/^(\s*)([\s\S]*?)(\s*)$/, (whole, before: string, plain: string, after: string) => (!plain || /[.#]|^(?:from|to|[\d.]+%)$/.test(plain) ? whole : `${before}#${own}${/^(?:svg|:root)$/.test(plain) ? "" : ` ${plain}`}${after}`)));

const inMask = (tag: Tag | null): boolean => tag !== null && (localName(tag) === "mask" || inMask(tag.parent));

/** Gives ids and class names a home of their own, so that those of two files never meet. */
function rename(markup: Markup, own: string, currentColor: boolean): Change[] {
  const ids = new Set(markup.tags.flatMap((tag) => attribute(tag, "id") ?? []));
  const styles = markup.tags.filter((tag) => localName(tag) === "style");
  const css = styles.map((tag) => inside(markup.source, tag)).join("\n");
  const classes = new Set([...css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(([, name]) => name));
  const id = (name: string) => (ids.has(name) ? `${own}-${name}` : name);
  const links = (text: string) => text.replace(/url\(\s*(["']?)#([^"')]+)\1\s*\)/g, (_, quote: string, name: string) => `url(${quote}#${id(name)}${quote})`);
  const changes: Change[] = [];
  for (const tag of markup.tags) {
    for (const one of tag.attributes) {
      let next = links(one.value);
      if (one.name === "id") next = id(one.value);
      else if ((one.name === "href" || one.name === "xlink:href") && one.value.startsWith("#")) next = `#${id(one.value.slice(1))}`;
      else if (one.name === "class") next = one.value.split(/\s+/).map((name) => (classes.has(name) ? `${own}-${name}` : name)).join(" ");
      else if (one.name === "begin" || one.name === "end") next = one.value.replace(/([\w-]+)(?=\.\w)/g, (name) => id(name));
      else if (/^aria-(?:labelledby|describedby)$/.test(one.name)) next = one.value.split(/\s+/).map(id).join(" ");
      // The white of a mask says how much shows. It is not a colour of the picture.
      if (currentColor && !inMask(tag)) {
        if (one.name === "style") next = cssToCurrent(next);
        else if ((one.name === "fill" || one.name === "stroke") && normalizeColor(one.value)) next = "currentColor";
      }
      if (next !== one.value) changes.push(...changeAttribute(tag, one.name, next));
    }
  }
  for (const tag of styles) {
    const text = inside(markup.source, tag);
    // Only names in selectors, which end where a block begins.
    const next = (currentColor ? cssToCurrent : String)(links(text)).replace(/[^{}]+(?=\{)/g, (selector) => atHome(selector, own).replace(/\.(-?[_a-zA-Z][\w-]*)/g, (whole, name: string) => (classes.has(name) ? `.${own}-${name}` : whole)).replace(/#(-?[_a-zA-Z][\w-]*)/g, (whole, name: string) => (name === own ? whole : `#${id(name)}`)));
    changes.push({ from: tag.open, to: tag.open + text.length, text: next });
  }
  return changes;
}

export function toSprite(files: readonly SpriteFile[], { prefix, currentColor }: SpriteOptions): Sprite {
  const symbols: SpriteSymbol[] = [];
  const skipped: string[] = [];
  const taken = new Set<string>();
  const spaces = new Map<string, string>();
  for (const { name, svg } of files) {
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

    const changes = rename(markup, id, currentColor);
    const ready = changes.length ? readMarkup(applyChanges(svg, changes)) : markup;
    if (!ready) {
      skipped.push(name);
      continue;
    }
    for (const one of ready.root.attributes) if (one.name.startsWith("xmlns:") && !spaces.has(one.name)) spaces.set(one.name, one.value);
    const viewBox = box ? [box.x, box.y, box.width, box.height].map((value) => num(value)).join(" ") : `0 0 ${num(w ?? 0)} ${num(h ?? 0)}`;
    // Colours and line styles on the <svg> are what its shapes inherit, so they move to the symbol.
    const kept = ready.root.attributes.filter((one) => PRESENTATION.test(one.name)).map((one) => ` ${one.name}="${encodeAttribute(one.value)}"`);
    const text = `<symbol id="${encodeAttribute(id)}" viewBox="${viewBox}"${kept.join("")}>${inside(ready.source, ready.root).trim()}</symbol>`;
    const [width, height] = [w ?? (box && h ? (h * box.width) / box.height : box?.width) ?? 24, h ?? (box && w ? (w * box.height) / box.width : box?.height) ?? 24];
    symbols.push({ id, name, viewBox, width, height, markup: text });
  }
  const used = [...spaces].filter(([name]) => symbols.some((one) => one.markup.includes(`${name.slice(6)}:`)));
  const head = `<svg xmlns="http://www.w3.org/2000/svg"${used.map(([name, value]) => ` ${name}="${encodeAttribute(value)}"`).join("")}>`;
  return { svg: `${head}\n${symbols.map((one) => one.markup).join("\n")}\n</svg>\n`, head, symbols, skipped };
}

/** One symbol as a picture of its own, drawn through the same <use> a page would write. */
export function symbolPicture(sprite: Sprite, symbol: SpriteSymbol, color: string): string {
  return `${sprite.head.slice(0, -1)} viewBox="${symbol.viewBox}" width="${num(symbol.width)}" height="${num(symbol.height)}" color="${color}">${symbol.markup}<use href="#${encodeAttribute(symbol.id)}"/></svg>`;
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
