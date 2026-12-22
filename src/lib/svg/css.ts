/**
 * What the <style> of a file says about its elements, without a browser. Only rules that hold at rest count: those
 * that wait for a pointer, a screen width or a place among brothers and sisters are left out.
 */
import type { Tag } from "./markup";

/** What the rules say about one property, and whether it even beats a style="…". */
export type Said = { value: string; important: boolean };
export type Look = ReadonlyMap<string, Said>;

type Part = { name: string | null; id: string | null; classes: string[]; has: [name: string, value: string | null][] };
type Rule = {
  /** From the outside in. `child` is set when the element before has to be the parent itself. */
  steps: { part: Part; child: boolean }[];
  weight: number;
  order: number;
  says: [property: string, said: Said][];
};
/** Sorted by the last part of their selectors, so that every element only has to look at a few of them. */
export type Rules = { ids: Map<string, Rule[]>; classes: Map<string, Rule[]>; names: Map<string, Rule[]>; any: Rule[] };

const localOf = (tag: Tag): string => tag.name.slice(tag.name.indexOf(":") + 1);
const get = (tag: Tag, name: string): string | null => tag.attributes.find((one) => one.name === name)?.value ?? null;

function readPart(text: string): Part | null {
  const found = /^([\w-]+|\*)?((?:[.#][^\s.#[\]:>+~]+|\[[^\]]*\])*)$/.exec(text);
  if (!found) return null;
  const part: Part = { name: !found[1] || found[1] === "*" ? null : found[1], id: null, classes: [], has: [] };
  for (const [piece] of found[2].matchAll(/[.#][^.#[\]]+|\[[^\]]*\]/g)) {
    if (piece[0] === ".") part.classes.push(piece.slice(1));
    else if (piece[0] === "#") part.id = piece.slice(1);
    else {
      const has = /^\[\s*([\w:-]+)\s*(?:=\s*["']?([^"']*?)["']?\s*)?\]$/.exec(piece);
      if (!has) return null;
      part.has.push([has[1], has[2] ?? null]);
    }
  }
  return part;
}

/** Null for everything that cannot be decided by looking at an element and those around it. */
function readSelector(text: string): Pick<Rule, "steps" | "weight"> | null {
  const steps: Rule["steps"] = [];
  let [child, weight] = [false, 0];
  for (const word of text.replace(/\s*>\s*/g, " > ").trim().split(/\s+/)) {
    if (word === ">") {
      child = true;
      continue;
    }
    const part = readPart(word);
    if (!part) return null;
    steps.push({ part, child });
    weight += (part.id ? 10_000 : 0) + (part.classes.length + part.has.length) * 100 + (part.name ? 1 : 0);
    child = false;
  }
  return steps.length && !child ? { steps, weight } : null;
}

/** "fill: red; stroke: url(a;b)" piece by piece. What stands in quotes or brackets stays in one piece. */
function readDeclarations(text: string): Rule["says"] {
  return (text.match(/(?:[^;("']|\([^)]*\)|"[^"]*"|'[^']*')+/g) ?? []).flatMap((one): Rule["says"] => {
    const colon = one.indexOf(":");
    if (colon < 1) return [];
    const value = one.slice(colon + 1).trim();
    const plain = value.replace(/\s*!\s*important$/i, "");
    return plain ? [[one.slice(0, colon).trim().toLowerCase(), { value: plain, important: plain !== value }]] : [];
  });
}

export function readRules(css: string): Rules {
  const rules: Rules = { ids: new Map(), classes: new Map(), names: new Map(), any: [] };
  const text = css.replace(/\/\*[\s\S]*?\*\//g, " ");
  let order = 0;
  for (let at = 0; ; ) {
    const open = text.indexOf("{", at);
    if (open < 0) return rules;
    // "@import …;" and its like stand before the selector.
    const selectors = text.slice(Math.max(at, text.lastIndexOf(";", open) + 1), open).trim();
    let depth = 1;
    let end = open + 1;
    for (; end < text.length && depth; end += 1) depth += text[end] === "{" ? 1 : text[end] === "}" ? -1 : 0;
    at = end;
    if (!selectors || selectors[0] === "@") continue;
    const says = readDeclarations(text.slice(open + 1, end - 1));
    if (!says.length) continue;
    for (const selector of selectors.split(",")) {
      const read = readSelector(selector);
      if (!read) continue;
      const rule: Rule = { ...read, order: order++, says };
      const { id, classes, name } = rule.steps[rule.steps.length - 1].part;
      const [shelf, key]: [Map<string, Rule[]> | null, string] = id ? [rules.ids, id] : classes.length ? [rules.classes, classes[0]] : name ? [rules.names, name] : [null, ""];
      if (!shelf) rules.any.push(rule);
      else if (shelf.has(key)) shelf.get(key)?.push(rule);
      else shelf.set(key, [rule]);
    }
  }
}

const fits = ({ name, id, classes, has }: Part, tag: Tag, as: string): boolean =>
  (name === null || name === as) &&
  (id === null || id === get(tag, "id")) &&
  (!classes.length || classes.every((one) => (get(tag, "class") ?? "").split(/\s+/).includes(one))) &&
  has.every(([attribute, value]) => (value === null ? get(tag, attribute) !== null : get(tag, attribute) === value));

function reaches(steps: Rule["steps"], tag: Tag, as: string, at = steps.length - 1): boolean {
  if (!fits(steps[at].part, tag, as)) return false;
  if (at === 0) return true;
  for (let outer = tag.parent; outer; outer = outer.parent) {
    if (reaches(steps, outer, localOf(outer), at - 1)) return true;
    if (steps[at].child) return false;
  }
  return false;
}

/** What all rules together say about an element. `as` asks what they would say if it were of another kind. */
export function lookOf(rules: Rules, tag: Tag, as = localOf(tag)): Look | null {
  const id = get(tag, "id");
  const candidates = [
    ...rules.any,
    ...(rules.names.get(as) ?? []),
    ...(get(tag, "class") ?? "").split(/\s+/).flatMap((one) => rules.classes.get(one) ?? []),
    ...((id && rules.ids.get(id)) || []),
  ];
  const found = candidates.filter((rule) => reaches(rule.steps, tag, as)).sort((a, b) => a.weight - b.weight || a.order - b.order);
  if (!found.length) return null;
  const look = new Map<string, Said>();
  for (const { says } of found) for (const [property, said] of says) if (said.important || !look.get(property)?.important) look.set(property, said);
  return look;
}

/** The text of a <style> as a style sheet, whichever way it was wrapped. */
export const plainCss = (text: string, decode: (text: string) => string): string =>
  text.includes("<![CDATA[") ? text.replace(/<!\[CDATA\[|\]\]>/g, "") : decode(text.replace(/<!--|-->/g, ""));
