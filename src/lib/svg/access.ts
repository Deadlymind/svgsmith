/** The name and description of a drawing for people who cannot see it. */
import { applyChanges, attribute, type Change, changeAttribute, decodeEntities, inside, localName, type Markup, readMarkup, type Tag } from "./markup";

export type Names = {
  title: string;
  description: string;
  /** Pure decoration: screen readers are told to skip it. */
  decorative: boolean;
};

const child = (markup: Markup, name: string): Tag | undefined => markup.root.children.find((tag) => localName(tag) === name);
const words = (text: string) => decodeEntities(text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

export function readNames(source: string): Names {
  const markup = readMarkup(source);
  if (!markup) return { title: "", description: "", decorative: false };
  const text = (name: string) => {
    const tag = child(markup, name);
    return tag ? words(inside(source, tag)) : "";
  };
  return { title: text("title") || (attribute(markup.root, "aria-label") ?? ""), description: text("desc"), decorative: attribute(markup.root, "aria-hidden") === "true" };
}

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Writes a title and a description as the first things in the file, where screen readers look for them, and
 * says on the root that it is one picture. A decorative drawing is hidden from them instead.
 */
export function writeNames(source: string, { title, description, decorative }: Names): string {
  const markup = readMarkup(source);
  if (!markup) throw new Error("Fix the markup first: it is not valid SVG.");
  const { root } = markup;
  const prefix = root.name.slice(0, root.name.indexOf(":") + 1);
  const changes: Change[] = [];
  let first = "";
  for (const [name, text] of [["title", title.trim()], ["desc", description.trim()]] as const) {
    const found = child(markup, name);
    if (text) {
      const whole = `<${prefix}${name}>${escaped(text)}</${prefix}${name}>`;
      if (found) changes.push({ from: found.start, to: found.end, text: whole });
      else first += whole;
    } else if (found) changes.push({ from: found.start, to: found.end, text: "" });
  }
  changes.push(...changeAttribute(root, "aria-label", null));
  changes.push(...changeAttribute(root, "aria-hidden", decorative ? "true" : null));
  changes.push(...changeAttribute(root, "role", !decorative && title.trim() ? "img" : null));
  if (root.empty) {
    if (first) changes.push({ from: source.lastIndexOf("/", root.open), to: root.open, text: `>${first}</${root.name}>` });
  } else if (first) changes.push({ from: root.open, to: root.open, text: first });
  return applyChanges(source, changes);
}
