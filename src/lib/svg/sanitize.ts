import { attribute, localName, readMarkup } from "./markup";
import { parseSvg, serializeSvg } from "./parse";

export type SanitizeReport = {
  /** <script> and other elements that can run code or embed another document. */
  scripts: number;
  /** Event handler attributes such as onload and onclick. */
  handlers: number;
  /** Links to files outside the SVG: remote images, external <use> targets, CSS imports and url() values. */
  external: number;
};

export const EMPTY_REPORT: SanitizeReport = { scripts: 0, handlers: 0, external: 0 };

export function reportTotal(report: SanitizeReport): number {
  return report.scripts + report.handlers + report.external;
}

export function describeReport(report: SanitizeReport): string {
  const parts: string[] = [];
  if (report.scripts) parts.push(`${report.scripts} script${report.scripts === 1 ? "" : "s"} or embedded document${report.scripts === 1 ? "" : "s"}`);
  if (report.handlers) parts.push(`${report.handlers} event handler${report.handlers === 1 ? "" : "s"}`);
  if (report.external) parts.push(`${report.external} external reference${report.external === 1 ? "" : "s"}`);
  return parts.join(", ");
}

/** Elements that execute code, embed other documents, or pull in outside resources. */
const BLOCKED_ELEMENTS = new Set([
  "script",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "link",
  "meta",
  "base",
  "audio",
  "video",
  "source",
  "track",
  "form",
  "handler",
  "listener",
]);

/**
 * Attributes of HTML elements (inside <foreignObject>) that load or send something. SVG does not
 * use them, so they are removed wherever they appear. xml:base is here because it would turn the
 * local #references of a file into remote ones.
 */
const REMOTE_ATTRIBUTES = new Set([
  "srcset",
  "poster",
  "background",
  "action",
  "formaction",
  "ping",
  "data",
  "srcdoc",
  "manifest",
  "codebase",
  "lowsrc",
  "dynsrc",
  "base",
]);

const ANIMATION_ELEMENTS = new Set(["animate", "set", "animatetransform", "animatemotion"]);
/** What is written into the file itself is no reference to the outside, and as a picture or a font it cannot run anything. */
const EMBEDDED = /^data:/i;
const PICTURES = new Set(["image", "feimage", "img"]);
/** A link does nothing until somebody follows it. These would run a script or open a page made up by the file. */
const UNSAFE_LINK = /^(?:javascript|vbscript|data|blob):/i;

/** Browsers ignore whitespace and control characters inside a URL scheme, so they are dropped before testing. */
function compact(url: string): string {
  let out = "";
  for (const char of url) if (char.charCodeAt(0) > 0x20) out += char;
  return out;
}

function isLocalUrl(value: string): boolean {
  return compact(value).startsWith("#");
}

/** `@\69mport` and `u\72l(` are `@import` and `url(` to a browser: undo escaped letters before filtering. */
function decodeCssEscapes(css: string): string {
  return css.replace(/\\(?:([0-9a-f]{1,6})[ \t\n\r\f]?|([\s\S]))/gi, (whole, hex?: string, char?: string) => {
    const decoded = hex !== undefined ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)) : (char ?? "");
    return /^[a-z]$/i.test(decoded) ? decoded : whole;
  });
}

/** Up to its semicolon, and those in quotes and brackets do not count: Google Fonts writes "wght@400;700". */
const IMPORT = /@import\b(?:[^;"'(]|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|\([^)]*(?:\)|$))*;?/gi;
const URL_VALUE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
/** Its strings are addresses too, apart from those that name a type. */
const IMAGE_SET = /(?:-webkit-)?image-set\((?:[^()"']|"[^"]*"|'[^']*'|\([^()]*\))*(?:\)|$)/gi;
/** "url(x) red" paints red when there is no x. Nothing is painted without the red. */
const PAINT = /((?:^|[{;\s])(?:fill|stroke)\s*:\s*)url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)\s*([^;}!]*)/gi;

function isAllowedUrl(target: string): boolean {
  return isLocalUrl(target) || EMBEDDED.test(compact(target));
}
const setIsAllowed = (set: string): boolean => [...set.replace(/type\([^)]*\)|url\([^)]*\)/gi, "").matchAll(/"([^"]*)"|'([^']*)'/g)].every(([, a, b]) => isAllowedUrl(a ?? b));
/** A namespace looks like an address, but nothing is ever fetched from there. */
const isName = (css: string, at: number): boolean => /@namespace\b[^;{}]*$/i.test(css.slice(Math.max(0, at - 200), at));

/** Rewrites CSS so that only same-document url(#id) values and embedded bitmaps and fonts survive. */
export function cleanCss(input: string, report: SanitizeReport): string {
  const css = decodeCssEscapes(input);
  const struck = (instead: string) => {
    report.external += 1;
    return instead;
  };
  let out = css.replace(IMPORT, () => struck(""));
  out = out.replace(PAINT, (whole, start: string, a?: string, b?: string, c?: string, otherwise = "") => (isAllowedUrl((a ?? b ?? c ?? "").trim()) ? whole : struck(start + (otherwise.trim() || "none"))));
  out = out.replace(IMAGE_SET, (whole) => (setIsAllowed(whole) ? whole : struck("none")));
  out = out.replace(URL_VALUE, (whole, a: string | undefined, b: string | undefined, c: string | undefined, at: number) => (isAllowedUrl((a ?? b ?? c ?? "").trim()) || isName(out, at) ? whole : struck("none")));
  // Legacy script hooks in CSS. No current browser runs them, but they have no place in an SVG.
  // Only the property named exactly "behavior": scroll-behavior is ordinary CSS.
  out = out.replace(/expression\s*\(|-moz-binding\s*:|(?<![\w-])behavior\s*:/gi, (whole) => {
    report.scripts += 1;
    return `removed-${whole.replace(/[^a-z-]/gi, "")}`;
  });
  return out;
}

type Kind = keyof SanitizeReport;

/** What an attribute would do. Null when it may stay. Names come without their prefix and in lower case. */
function judge(tag: string, name: string, value: string): Kind | null {
  if (name.startsWith("on")) return "handlers";
  if (REMOTE_ATTRIBUTES.has(name)) return "external";
  if (name === "href" || name === "src") {
    const url = compact(value);
    if (url === "" || url.startsWith("#")) return null;
    if (PICTURES.has(tag) && EMBEDDED.test(url)) return null;
    if (tag === "a" || tag === "area") return UNSAFE_LINK.test(url) ? "scripts" : null;
    return /^(?:javascript|vbscript):/i.test(url) ? "scripts" : "external";
  }
  if (name !== "style" && /url\(/i.test(decodeCssEscapes(value))) {
    const found = { scripts: 0, handlers: 0, external: 0 };
    cleanCss(value, found);
    if (found.external) return "external";
  }
  return null;
}

/** An animation can write a script URL into href, or set an event handler, after loading. */
const animatesLinks = (tag: string, target: string | null): boolean => ANIMATION_ELEMENTS.has(tag) && /^(?:href|xlink:href|on.*)$/i.test((target ?? "").trim());

/** Where in the text the sanitiser would strike something out, for showing it. Uses the same rules. */
export function unsafeParts(source: string): { from: number; to: number; kind: Kind }[] {
  const markup = readMarkup(source);
  if (!markup) return [];
  const found: { from: number; to: number; kind: Kind }[] = [];
  let past = 0;
  for (const tag of markup.tags) {
    if (tag.start < past) continue;
    const name = localName(tag).toLowerCase();
    if (BLOCKED_ELEMENTS.has(name) || animatesLinks(name, attribute(tag, "attributeName"))) {
      found.push({ from: tag.start, to: tag.end, kind: "scripts" });
      past = tag.end;
      continue;
    }
    for (const one of tag.attributes) {
      const own = one.name.slice(one.name.indexOf(":") + 1).toLowerCase();
      const css: SanitizeReport = { scripts: 0, handlers: 0, external: 0 };
      if (own === "style") cleanCss(one.value, css);
      const kind = css.external ? "external" : css.scripts ? "scripts" : judge(name, own, one.value);
      if (kind && !one.name.startsWith("xmlns")) found.push({ from: one.start, to: one.end, kind });
    }
    if (name === "style") {
      const css = source.slice(tag.open, tag.end);
      const mark = (match: RegExpExecArray) => found.push({ from: tag.open + match.index, to: tag.open + match.index + match[0].length, kind: "external" });
      for (const match of css.matchAll(IMPORT)) mark(match);
      const rest = css.replace(IMPORT, (rule) => " ".repeat(rule.length));
      for (const match of rest.matchAll(IMAGE_SET)) if (!setIsAllowed(match[0])) mark(match);
      for (const match of rest.matchAll(URL_VALUE)) if (!isAllowedUrl((match[1] ?? match[2] ?? match[3] ?? "").trim()) && !isName(rest, match.index)) mark(match);
    }
  }
  return found;
}

function sanitizeElement(el: Element, report: SanitizeReport) {
  const tag = el.localName.toLowerCase();
  for (const attr of Array.from(el.attributes)) {
    const name = attr.localName.toLowerCase();
    if (attr.name === "xmlns" || attr.prefix === "xmlns") continue;
    const kind = judge(tag, name, attr.value);
    if (kind) {
      // Without the attribute the shape would turn black.
      if (kind === "external" && (name === "fill" || name === "stroke")) attr.value = attr.value.replace(/^.*url\([^)]*\)\s*/i, "") || "none";
      else el.removeAttributeNode(attr);
      report[kind] += 1;
    } else if (name === "style") {
      const cleaned = cleanCss(attr.value, report);
      if (cleaned !== attr.value) attr.value = cleaned;
    }
  }
}

/**
 * Removes everything in an SVG that could run code or load something from outside the file:
 * scripts, event handlers, embedded documents, remote images, external <use> targets, CSS
 * imports and non-local url() values, entities kept elsewhere and stylesheet instructions.
 * The markup is returned untouched when there was nothing to remove.
 */
export function sanitizeSvg(svg: string): { svg: string; report: SanitizeReport } {
  const parsed = parseSvg(svg);
  const report: SanitizeReport = { scripts: 0, handlers: 0, external: 0 };
  if (!parsed.ok) return { svg, report };
  const { doc } = parsed;

  if (doc.doctype) {
    // Illustrator declares its namespaces here. The parser has put them in already, with everything that was hidden in them.
    if (/<!ENTITY[^>"']*\s(?:SYSTEM|PUBLIC)\s/i.test(svg)) report.external += 1;
    doc.doctype.remove();
  }

  const doomed: Node[] = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      if (!/^xml-stylesheet$/i.test(node.nodeName)) continue;
      doomed.push(node);
      report.external += 1;
      continue;
    }
    const el = node as Element;
    const tag = el.localName.toLowerCase();
    if (BLOCKED_ELEMENTS.has(tag)) {
      doomed.push(el);
      report.scripts += 1;
      continue;
    }
    if (animatesLinks(tag, el.getAttribute("attributeName"))) {
      doomed.push(el);
      report.scripts += 1;
      continue;
    }
    sanitizeElement(el, report);
    if (tag === "style" && el.textContent) {
      const cleaned = cleanCss(el.textContent, report);
      if (cleaned !== el.textContent) el.textContent = cleaned;
    }
  }
  for (const node of doomed) node.parentNode?.removeChild(node);

  if (reportTotal(report) === 0) return { svg, report };
  return { svg: serializeSvg(doc), report };
}
