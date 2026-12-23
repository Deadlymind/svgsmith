/**
 * Reads SVG markup without a browser: every start tag with its attributes, and where each of them stands in
 * the text. It works the same in a worker, in a test and while the site is built, and because it knows the
 * positions, one number of a file can be changed without touching the rest of it.
 */
import { type Look, lookOf, plainCss, readDeclarations, readRules, type Rules } from "./css";

export type Attribute = {
  name: string;
  /** The value with its entities read, as a browser sees it. */
  value: string;
  /** The whole attribute in the text, from its name to its closing quote. */
  start: number;
  end: number;
  /** The value in the text, between the quotes. */
  from: number;
  to: number;
};

export type Tag = {
  /** Position in document order, the same as in `getElementsByTagName("*")`. */
  index: number;
  name: string;
  attributes: Attribute[];
  parent: Tag | null;
  children: Tag[];
  /** From the opening bracket to the end of the start tag, and to the end of the whole element. */
  start: number;
  open: number;
  end: number;
  /** Written as <path/>, without an end tag. */
  empty: boolean;
  /** What the rules in the <style> of the file say about it. */
  look: Look | null;
};

export type Markup = { source: string; tags: Tag[]; root: Tag; rules: Rules | null };

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(text: string, own: ReadonlyMap<string, string> = new Map()): string {
  if (!text.includes("&")) return text;
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|([\w.:-]+));/gi, (whole, hex?: string, decimal?: string, name?: string) => {
    if (name) return NAMED[name] ?? own.get(name) ?? whole;
    const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Text that may stand between double quotes. */
export function encodeAttribute(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const SPACE = /\s/;

/** Null when the text is not one well-formed element. The browser's own parser says why, see parse.ts. */
export function readMarkup(source: string): Markup | null {
  const tags: Tag[] = [];
  const entities = new Map<string, string>();
  const length = source.length;
  let root: Tag | null = null;
  let current: Tag | null = null;
  let at = 0;
  const after = (end: string, from: number) => {
    const found = source.indexOf(end, from);
    return found < 0 ? -1 : found + end.length;
  };

  while (at < length) {
    at = source.indexOf("<", at);
    if (at < 0) break;
    const next = source[at + 1];
    if (next === "?") {
      at = after("?>", at + 2);
    } else if (next === "!") {
      if (source.startsWith("<!--", at)) at = after("-->", at + 4);
      else if (source.startsWith("<![CDATA[", at)) at = after("]]>", at + 9);
      else {
        // A DOCTYPE. Older editors declare entities in it and use them for their namespaces.
        const close = source.indexOf(">", at);
        const bracket = source.indexOf("[", at);
        if (bracket >= 0 && bracket < close) {
          const end = source.indexOf("]", bracket);
          if (end < 0) return null;
          for (const [, name, double, single] of source.slice(bracket, end).matchAll(/<!ENTITY\s+([\w.:-]+)\s+(?:"([^"]*)"|'([^']*)')\s*>/g)) entities.set(name, double ?? single);
          at = after(">", end);
        } else at = close < 0 ? -1 : close + 1;
      }
    } else if (next === "/") {
      const close = source.indexOf(">", at);
      if (close < 0 || !current || source.slice(at + 2, close).trim() !== current.name) return null;
      at = close + 1;
      current.end = at;
      current = current.parent;
    } else {
      const tag: Tag = { index: tags.length, name: "", attributes: [], parent: current, children: [], start: at, open: 0, end: 0, empty: false, look: null };
      let i = at + 1;
      while (i < length && !SPACE.test(source[i]) && source[i] !== ">" && source[i] !== "/") i += 1;
      tag.name = source.slice(at + 1, i);
      if (!tag.name) return null;
      for (;;) {
        while (i < length && SPACE.test(source[i])) i += 1;
        if (i >= length) return null;
        if (source[i] === ">") {
          i += 1;
          break;
        }
        if (source[i] === "/") {
          if (source[i + 1] !== ">") return null;
          tag.empty = true;
          i += 2;
          break;
        }
        const start = i;
        while (i < length && source[i] !== "=" && !SPACE.test(source[i]) && source[i] !== ">" && source[i] !== "/") i += 1;
        const name = source.slice(start, i);
        while (i < length && SPACE.test(source[i])) i += 1;
        if (source[i] !== "=") return null;
        i += 1;
        while (i < length && SPACE.test(source[i])) i += 1;
        const quote = source[i];
        if (quote !== '"' && quote !== "'") return null;
        const to = source.indexOf(quote, i + 1);
        if (to < 0) return null;
        // A line break inside a value counts as a space.
        tag.attributes.push({ name, value: decodeEntities(source.slice(i + 1, to).replace(/[\t\r\n]/g, " "), entities), start, end: to + 1, from: i + 1, to });
        i = to + 1;
      }
      tag.open = i;
      if (current) current.children.push(tag);
      else if (root) return null;
      else root = tag;
      tags.push(tag);
      if (tag.empty) tag.end = i;
      else current = tag;
      at = i;
    }
    if (at < 0) return null;
  }
  if (!root || current) return null;
  const styles = tags.filter((tag) => localName(tag) === "style" && !tag.empty && /^\s*(?:all|screen)?\s*$/i.test(attribute(tag, "media") ?? ""));
  const css = styles.map((tag) => plainCss(inside(source, tag), (text) => decodeEntities(text, entities))).join("\n");
  const rules = css.includes("{") ? readRules(css) : null;
  if (rules) for (const tag of tags) tag.look = lookOf(rules, tag);
  return { source, tags, root, rules };
}

/** The part of a name behind its prefix: "svg:path" is a path. */
export const localName = (tag: Tag): string => tag.name.slice(tag.name.indexOf(":") + 1);

export const attribute = (tag: Tag, name: string): string | null => tag.attributes.find((one) => one.name === name)?.value ?? null;

/** What a style="…" says about one property. */
export function declared(style: string | null, property: string): string | null {
  if (!style) return null;
  if (style.includes("(")) return readDeclarations(style).findLast(([name]) => name === property)?.[1].value ?? null;
  let found: string | null = null;
  for (const declaration of style.split(";")) {
    const colon = declaration.indexOf(":");
    if (colon > 0 && declaration.slice(0, colon).trim().toLowerCase() === property) found = declaration.slice(colon + 1).replace(/!\s*important\s*$/i, "").trim();
  }
  return found;
}

/** A presentation property of one element. style="…" wins over the rules of the file, and these over the attribute, as in a browser. */
export function property(tag: Tag, name: string): string | null {
  const rule = tag.look?.get(name);
  if (rule?.important) return rule.value;
  return declared(attribute(tag, "style"), name) ?? rule?.value ?? attribute(tag, name)?.trim() ?? null;
}

/** The same with everything it inherits from the elements around it. */
export function inherited(tag: Tag, name: string): string | null {
  for (let one: Tag | null = tag; one; one = one.parent) {
    const value = property(one, name);
    if (value !== null && value !== "" && value !== "inherit" && value !== "unset") return value;
  }
  return null;
}

export type Change = { from: number; to: number; text: string };

/** Several changes at once. Their positions all mean the text as it was before. */
export function applyChanges(source: string, changes: readonly Change[]): string {
  let out = "";
  let at = 0;
  for (const change of [...changes].sort((a, b) => a.from - b.from || a.to - b.to)) {
    out += source.slice(at, change.from) + change.text;
    at = change.to;
  }
  return out + source.slice(at);
}

/** The change that gives an element an attribute, or takes it away with null. */
export function changeAttribute(tag: Tag, name: string, value: string | null): Change[] {
  const found = tag.attributes.find((one) => one.name === name);
  if (found) return value === null ? [{ from: found.start - 1, to: found.end, text: "" }] : [{ from: found.start, to: found.end, text: `${name}="${encodeAttribute(value)}"` }];
  if (value === null) return [];
  const at = tag.start + 1 + tag.name.length;
  return [{ from: at, to: at, text: ` ${name}="${encodeAttribute(value)}"` }];
}

/** The text between the start and the end tag. */
export const inside = (source: string, tag: Tag): string => (tag.empty ? "" : source.slice(tag.open, closing(source, tag)));

/** Where the end tag begins. */
export const closing = (source: string, tag: Tag): number => (tag.empty ? tag.open : source.lastIndexOf("</", tag.end - 1));
