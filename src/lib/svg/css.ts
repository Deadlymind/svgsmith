/**
 * What the <style> of a file says about its elements, without a browser. Only rules that hold at rest count: those
 * that wait for a pointer, a screen width or a place among brothers and sisters are left out.
 */
import type { Tag } from "./markup";

/** What the rules say about one property, and whether it even beats a style="…". */
export type Said = { value: string; important: boolean };
export type Look = ReadonlyMap<string, Said>;

type Part = { name: string | null; id: string | null; classes: string[]; has: [name: string, value: string | null][]; root: boolean };
type Rule = {
  /** From the outside in. `child` is set when the element before has to be the parent itself. */
  steps: { part: Part; child: boolean }[];
  weight: number;
  order: number;
  says: [property: string, said: Said][];
};
/** Sorted by the last part of their selectors, so that every element only has to look at a few of them. */
export type Rules = {
  ids: Map<string, Rule[]>;
  classes: Map<string, Rule[]>;
  names: Map<string, Rule[]>;
  any: Rule[];
  /** Some rules could not be followed, though they may count at rest. */
  missed: boolean;
};

const localOf = (tag: Tag): string => tag.name.slice(tag.name.indexOf(":") + 1);
const get = (tag: Tag, name: string): string | null => tag.attributes.find((one) => one.name === name)?.value ?? null;

function readPart(whole: string): Part | null {
  const text = whole.replace(":root", "");
  if (!text) return { name: null, id: null, classes: [], has: [], root: true };
  const found = /^([\w-]+|\*)?((?:[.#][^\s.#[\]:>+~]+|\[[^\]]*\])*)$/.exec(text);
  if (!found) return null;
  const part: Part = { name: !found[1] || found[1] === "*" ? null : found[1], id: null, classes: [], has: [], root: text !== whole };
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
    weight += (part.id ? 10_000 : 0) + (part.classes.length + part.has.length + (part.root ? 1 : 0)) * 100 + (part.name ? 1 : 0);
    child = false;
  }
  return steps.length && !child ? { steps, weight } : null;
}

/** "fill: red; stroke: url(a;b)" piece by piece. What stands in quotes or brackets stays in one piece. */
export function readDeclarations(text: string): [property: string, said: Said][] {
  return (text.match(/(?:[^;("']|\([^)]*\)|"[^"]*"|'[^']*')+/g) ?? []).flatMap((one): [string, Said][] => {
    const colon = one.indexOf(":");
    if (colon < 1) return [];
    const value = one.slice(colon + 1).trim();
    const plain = value.replace(/\s*!\s*important$/i, "");
    const name = one.slice(0, colon).trim();
    return plain ? [[name.startsWith("--") ? name : name.toLowerCase(), { value: plain, important: plain !== value }]] : [];
  });
}

/** These wait for a pointer or a key, or style something that no drawing has. */
const WAITS = /::|:(?:hover|focus|active|visited|target)/;
/** These say nothing about an element by themselves. */
const APART = /^@(?:-\w+-)?(?:font-face|keyframes|page|property|counter-style|font-feature-values|font-palette-values)\b/i;

export function readRules(css: string): Rules {
  const rules: Rules = { ids: new Map(), classes: new Map(), names: new Map(), any: [], missed: false };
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
    if (selectors[0] === "@" && !APART.test(selectors)) rules.missed = true;
    if (!selectors || selectors[0] === "@") continue;
    const says = readDeclarations(text.slice(open + 1, end - 1));
    if (!says.length) continue;
    for (const selector of selectors.split(",")) {
      const read = readSelector(selector);
      if (!read && !WAITS.test(selector)) rules.missed = true;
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

const fits = ({ name, id, classes, has, root }: Part, tag: Tag, as: string): boolean =>
  (!root || !tag.parent) &&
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

// ---------------------------------------------------------------------------------------------
// The sheet itself

export type Block = {
  /** What stands before the bracket: a selector, or "@media (…)". */
  head: string;
  body: string;
  /** The block around this one. */
  outer: Block | null;
};

/** Where a quoted text, a comment or an address without quotes ends that begins here. The same place when none does. */
function past(css: string, at: number): number {
  const char = css[at];
  if (char === "\\") return at + 2;
  if (char === '"' || char === "'") {
    for (let i = at + 1; i < css.length; i += 1) {
      if (css[i] === "\\") i += 1;
      else if (css[i] === char) return i + 1;
    }
    return css.length;
  }
  if (char === "/" && css[at + 1] === "*") {
    const end = css.indexOf("*/", at + 2);
    return end < 0 ? css.length : end + 2;
  }
  if (/^url\((?!\s*["'])/i.test(css.slice(at, at + 12))) {
    const end = css.indexOf(")", at);
    return end < 0 ? css.length : end + 1;
  }
  return at;
}

/** All blocks of a style sheet, also those that stand inside others. */
export function readBlocks(css: string): Block[] {
  const blocks: Block[] = [];
  const open: { block: Block; from: number }[] = [];
  let [start, brackets] = [0, 0];
  for (let at = 0; at < css.length; ) {
    const end = past(css, at);
    if (end > at) {
      at = end;
      continue;
    }
    const char = css[at];
    if (char === "(") brackets += 1;
    else if (char === ")") brackets = Math.max(0, brackets - 1);
    else if (!brackets && char === ";") start = at + 1;
    else if (char === "{") {
      const block: Block = { head: css.slice(start, at).replace(/\/\*[\s\S]*?\*\//g, " ").trim(), body: "", outer: open.at(-1)?.block ?? null };
      blocks.push(block);
      open.push({ block, from: at + 1 });
      [start, brackets] = [at + 1, 0];
    } else if (char === "}") {
      const last = open.pop();
      if (last) last.block.body = css.slice(last.from, at);
      [start, brackets] = [at + 1, 0];
    }
    at += 1;
  }
  return blocks;
}

/** A shorter style sheet that says the same, whatever rules it holds: only comments and blanks go. */
export function squeezeCss(css: string): string {
  let out = "";
  for (let at = 0; at < css.length; ) {
    const end = past(css, at);
    if (end > at) {
      if (!css.startsWith("/*", at)) out += css.slice(at, end);
      at = end;
      continue;
    }
    const char = css[at];
    at += 1;
    if (/\s/.test(char)) {
      while (at < css.length && /\s/.test(css[at])) at += 1;
      // An empty custom property is written with a blank.
      const needed = out && !/[\s{};,(]$/.test(out) && at < css.length && !/[{},)!]/.test(css[at]) && (css[at] === ";" ? out.endsWith(":") : !out.endsWith(":"));
      if (needed) out += " ";
    } else if (char === "}" && out.endsWith(";")) out = `${out.slice(0, -1)}}`;
    else if (char !== ";" || (out && !/[{;]$/.test(out))) out += char;
  }
  return out.trim();
}

/**
 * Hands every selector of a sheet to `change` and writes its answer in its place. `nested` is true inside another rule,
 * where a selector already belongs to the one around it. The steps of @keyframes are no selectors.
 */
export function mapSelectors(css: string, change: (selector: string, nested: boolean) => string): string {
  const around: ("sheet" | "rule" | "other")[] = [];
  let out = "";
  let start = 0;
  for (let at = 0; at < css.length; ) {
    const end = past(css, at);
    if (end > at) {
      at = end;
      continue;
    }
    const char = css[at];
    at += 1;
    if (char === "{") {
      const [, before, head, after] = /^((?:\s|\/\*[\s\S]*?\*\/)*)([\s\S]*?)(\s*)$/.exec(css.slice(start, at - 1)) as RegExpExecArray;
      const now = around.at(-1) ?? "sheet";
      const rule = now !== "other" && head[0] !== "@";
      out += `${before}${rule ? change(head, now === "rule") : head}${after}{`;
      around.push(rule ? "rule" : now !== "other" && /^@(?:-\w+-)?(?:media|supports|layer|container|scope|starting-style|document)\b/i.test(head) ? now : "other");
      start = at;
    } else if (char === "}" || char === ";") {
      if (char === "}") around.pop();
      out += css.slice(start, at);
      start = at;
    }
  }
  return out + css.slice(start);
}

/** A list at its commas. Those in brackets and quotes do not count. */
export const splitList = (text: string): string[] => text.match(/(?:[^,("'[\\]|\\[\s\S]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|\[[^\]]*\]|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[("'[])+/g) ?? [];
