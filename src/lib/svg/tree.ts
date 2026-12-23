/** A file as elements and texts, for everything that writes it down in another language. */
import { decodeEntities, readMarkup, type Tag } from "./markup";
import { parseLength } from "./parse";

export type XmlElement = {
  name: string;
  attributes: [name: string, value: string][];
  children: XmlNode[];
  /** Its contents as HTML, where a language cannot take them as elements. */
  html?: string;
};
export type XmlNode = XmlElement | string;

const KEEPS_BLANKS = new Set(["text", "tspan", "textPath", "a", "title", "desc", "style", "pre"]);

/** Null when the text is not one well-formed element. Comments and declarations are left out. */
export function readTree(source: string): XmlElement | null {
  const markup = readMarkup(source);
  if (!markup) return null;
  /** In HTML every blank between two elements counts. */
  const inHtml = (tag: Tag | null): boolean => tag !== null && (tag.name === "foreignObject" ? tag.children.length > 0 : inHtml(tag.parent));
  const text = (from: number, to: number, parent: Tag): string[] => {
    let out = "";
    for (const [part] of source.slice(from, to).matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|[^<]+/g)) {
      if (part.startsWith("<![CDATA[")) out += part.slice(9, -3);
      else if (!part.startsWith("<")) out += decodeEntities(part);
    }
    return out.trim() === "" && !(out && (KEEPS_BLANKS.has(parent.name) || (parent.name !== "foreignObject" && inHtml(parent)))) ? [] : [out];
  };
  const build = (tag: Tag): XmlElement => {
    const children: XmlNode[] = [];
    let at = tag.open;
    for (const child of tag.children) {
      children.push(...text(at, child.start, tag), build(child));
      at = child.end;
    }
    if (!tag.empty) children.push(...text(at, source.lastIndexOf("</", tag.end - 1), tag));
    return { name: tag.name, attributes: tag.attributes.map(({ name, value }) => [name, value]), children };
  };
  return build(markup.root);
}

export const get = (element: XmlElement, name: string): string | undefined => element.attributes.find(([key]) => key === name)?.[1];

export function set(element: XmlElement, name: string, value: string | null): void {
  const at = element.attributes.findIndex(([key]) => key === name);
  if (value === null) {
    if (at >= 0) element.attributes.splice(at, 1);
  } else if (at >= 0) element.attributes[at] = [name, value];
  else element.attributes.push([name, value]);
}

/** Everything below an element, itself included. */
export function* walk(element: XmlElement): Generator<XmlElement> {
  yield element;
  for (const child of element.children) if (typeof child !== "string") yield* walk(child);
}

/** Makes sure that the file can be scaled: a viewBox from its width and height when it has none. */
export function giveViewBox(root: XmlElement): void {
  if (get(root, "viewBox")) return;
  const [w, h] = [parseLength(get(root, "width") ?? null), parseLength(get(root, "height") ?? null)];
  if (w && h) set(root, "viewBox", `0 0 ${w} ${h}`);
}
