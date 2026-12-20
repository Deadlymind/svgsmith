import { num, parseLength, parseSvg, readDimensions, serializeSvg, SVG_NS, type ViewBox } from "./parse";

/** Parses, lets `change` rewrite the document, and returns the new markup. */
function rewrite(source: string, change: (doc: XMLDocument, root: SVGSVGElement) => void): string {
  const parsed = parseSvg(source);
  if (!parsed.ok) throw new Error("Fix the markup first: it is not valid SVG.");
  change(parsed.doc, parsed.root);
  return serializeSvg(parsed.doc);
}

function elements(doc: XMLDocument): Element[] {
  return Array.from(doc.getElementsByTagName("*"));
}

// ---------------------------------------------------------------------------------------------
// Colours

const COLOR_PROPS = ["fill", "stroke", "stop-color", "flood-color", "lighting-color", "color"];
const COLOR_PROP_PATTERN = COLOR_PROPS.join("|");
const NOT_A_COLOR = /^(?:none|currentcolor|inherit|initial|unset|revert|transparent|context-fill|context-stroke)$|url\(|var\(/i;

let probe: CanvasRenderingContext2D | null | undefined;

/**
 * Reduces any CSS colour (name, hex, rgb(), hsl()…) to #rrggbb, or #rrggbbaa when it is
 * translucent, using the browser's own colour parser. Returns null for non-colours.
 */
export function normalizeColor(value: string): string | null {
  const raw = value.trim();
  if (raw === "" || NOT_A_COLOR.test(raw)) return null;
  if (probe === undefined) probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  // An invalid value leaves fillStyle untouched, so two different starting points expose it.
  probe.fillStyle = "#000000";
  probe.fillStyle = raw;
  const first = probe.fillStyle;
  probe.fillStyle = "#ffffff";
  probe.fillStyle = raw;
  if (probe.fillStyle !== first) return null;
  if (first.startsWith("#")) return first.toLowerCase();
  const parts = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(first);
  if (!parts) return null;
  const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  const alpha = parts[4] === undefined ? 1 : Number(parts[4]);
  return `#${hex(Number(parts[1]))}${hex(Number(parts[2]))}${hex(Number(parts[3]))}${alpha >= 1 ? "" : hex(alpha * 255)}`;
}

/** Called for every colour in the file. Return a string to replace it, or null to leave it. */
type ColorVisitor = (color: string, property: string) => string | null;

function visitCss(css: string, pattern: RegExp, visit: ColorVisitor): string {
  return css.replace(pattern, (whole: string, lead: string, property: string, separator: string, value: string) => {
    const important = /\s*!important\s*$/i.exec(value)?.[0] ?? "";
    const bare = important ? value.slice(0, -important.length) : value;
    const color = normalizeColor(bare);
    if (!color) return whole;
    const replacement = visit(color, property.toLowerCase());
    if (replacement === null) return whole;
    const trailing = /\s*$/.exec(bare)?.[0] ?? "";
    return `${lead}${property}${separator}${replacement}${trailing}${important}`;
  });
}

function visitColors(doc: XMLDocument, visit: ColorVisitor, skip?: (el: Element) => boolean) {
  const inAttribute = new RegExp(`(^|;)(\\s*)(${COLOR_PROP_PATTERN})(\\s*:\\s*)([^;]+)`, "gi");
  const inStylesheet = new RegExp(`([{;]\\s*)(${COLOR_PROP_PATTERN})(\\s*:\\s*)([^;}]+)`, "gi");
  for (const el of elements(doc)) {
    if (skip?.(el)) continue;
    for (const property of COLOR_PROPS) {
      const value = el.getAttribute(property);
      if (value === null) continue;
      const color = normalizeColor(value);
      if (!color) continue;
      const replacement = visit(color, property);
      if (replacement !== null) el.setAttribute(property, replacement);
    }
    const style = el.getAttribute("style");
    if (style) {
      const next = style.replace(inAttribute, (whole: string, lead: string, space: string, property: string, separator: string, value: string) => {
        const color = normalizeColor(value.replace(/\s*!important\s*$/i, ""));
        if (!color) return whole;
        const replacement = visit(color, property.toLowerCase());
        if (replacement === null) return whole;
        const important = /\s*!important\s*$/i.exec(value)?.[0] ?? "";
        return `${lead}${space}${property}${separator}${replacement}${important}`;
      });
      if (next !== style) el.setAttribute("style", next);
    }
    if (el.localName === "style" && el.textContent) {
      const next = visitCss(el.textContent, inStylesheet, visit);
      if (next !== el.textContent) el.textContent = next;
    }
  }
}

export type ColorUse = { color: string; count: number; properties: string[] };

/** Every distinct colour the file sets, most used first. */
export function listColors(source: string): ColorUse[] {
  const parsed = parseSvg(source);
  if (!parsed.ok) return [];
  const found = new Map<string, { count: number; properties: Set<string> }>();
  visitColors(parsed.doc, (color, property) => {
    const entry = found.get(color) ?? { count: 0, properties: new Set<string>() };
    entry.count += 1;
    entry.properties.add(property);
    found.set(color, entry);
    return null;
  });
  return Array.from(found, ([color, entry]) => ({ color, count: entry.count, properties: Array.from(entry.properties).sort() })).sort(
    (a, b) => b.count - a.count || a.color.localeCompare(b.color),
  );
}

export function replaceColor(source: string, from: string, to: string): string {
  return rewrite(source, (doc) => visitColors(doc, (color) => (color === from ? to : null)));
}

/**
 * Makes the artwork take the colour of the surrounding text: every fill and stroke that sets a
 * colour becomes currentColor. Shapes that relied on the default black fill are covered by
 * putting fill="currentColor" on the root.
 */
export function toCurrentColor(source: string): { svg: string; count: number } {
  let count = 0;
  const svg = rewrite(source, (doc, root) => {
    visitColors(doc, (_color, property) => {
      if (property !== "fill" && property !== "stroke") return null;
      count += 1;
      return "currentColor";
    }, (el) => el.closest("mask") !== null); // a mask's white is luminance, not a colour to theme
    const rootStyle = root.getAttribute("style") ?? "";
    if (!root.hasAttribute("fill") && !/(^|;)\s*fill\s*:/i.test(rootStyle)) {
      root.setAttribute("fill", "currentColor");
      count += 1;
    }
  });
  return { svg, count };
}

// ---------------------------------------------------------------------------------------------
// viewBox

/** Reads the viewBox, creating one from width and height when the file has none. */
function ensureViewBox(root: SVGSVGElement): ViewBox {
  const dims = readDimensions(root);
  if (!dims.viewBox) {
    if (!dims.hasWidth || !dims.hasHeight) throw new Error("This SVG has neither a viewBox nor a width and height, so there is no area to work with.");
    root.setAttribute("viewBox", `0 0 ${num(dims.width)} ${num(dims.height)}`);
  }
  return dims.box;
}

function applyViewBox(root: SVGSVGElement, next: ViewBox) {
  if (!(next.width > 0 && next.height > 0)) throw new Error("The viewBox needs a width and height above zero.");
  const dims = readDimensions(root);
  const previous = ensureViewBox(root);
  root.setAttribute("viewBox", [next.x, next.y, next.width, next.height].map((n) => num(n)).join(" "));
  // Keep the same number of pixels per unit, so cropping does not stretch or rescale the artwork.
  const widthUnit = /[a-z%]+\s*$/i.exec(root.getAttribute("width") ?? "")?.[0] ?? "";
  const heightUnit = /[a-z%]+\s*$/i.exec(root.getAttribute("height") ?? "")?.[0] ?? "";
  if (dims.hasWidth && !/%/.test(widthUnit)) {
    const perUnit = dims.width / previous.width;
    const factor = parseLength(`1${widthUnit.trim()}`) ?? 1;
    root.setAttribute("width", `${num((next.width * perUnit) / factor, 3)}${widthUnit.trim()}`);
  }
  if (dims.hasHeight && !/%/.test(heightUnit)) {
    const perUnit = dims.height / previous.height;
    const factor = parseLength(`1${heightUnit.trim()}`) ?? 1;
    root.setAttribute("height", `${num((next.height * perUnit) / factor, 3)}${heightUnit.trim()}`);
  }
}

export function getViewBox(source: string): ViewBox | null {
  const parsed = parseSvg(source);
  if (!parsed.ok) return null;
  const dims = readDimensions(parsed.root);
  return dims.viewBox ?? (dims.hasWidth && dims.hasHeight ? dims.box : null);
}

export function setViewBox(source: string, box: ViewBox): string {
  return rewrite(source, (_doc, root) => applyViewBox(root, box));
}

export function padViewBox(source: string, padding: number): string {
  return rewrite(source, (_doc, root) => {
    const box = ensureViewBox(root);
    applyViewBox(root, { x: box.x - padding, y: box.y - padding, width: box.width + padding * 2, height: box.height + padding * 2 });
  });
}

// ---------------------------------------------------------------------------------------------
// Flip and rotate

export type Turn = "flip-h" | "flip-v" | "rotate-cw" | "rotate-ccw" | "rotate-180";

/** Children that describe the document rather than draw, and so stay outside the transform group. */
const NOT_DRAWN = new Set(["title", "desc", "metadata", "style", "defs", "script"]);

export function transformSvg(source: string, turn: Turn): string {
  return rewrite(source, (doc, root) => {
    const { x, y, width: w, height: h } = ensureViewBox(root);
    let matrix: number[];
    let quarter = false;
    switch (turn) {
      case "flip-h":
        matrix = [-1, 0, 0, 1, 2 * x + w, 0];
        break;
      case "flip-v":
        matrix = [1, 0, 0, -1, 0, 2 * y + h];
        break;
      case "rotate-180":
        matrix = [-1, 0, 0, -1, 2 * x + w, 2 * y + h];
        break;
      case "rotate-cw":
        // (x, y) lands at (y0 + h - y, x - x0) inside a new box that is h wide and w tall.
        matrix = [0, 1, -1, 0, y + h, -x];
        quarter = true;
        break;
      case "rotate-ccw":
        matrix = [0, -1, 1, 0, -y, x + w];
        quarter = true;
        break;
    }
    const group = doc.createElementNS(SVG_NS, "g");
    group.setAttribute("transform", `matrix(${matrix.map((n) => num(n)).join(" ")})`);
    const drawn = Array.from(root.childNodes).filter((node) => !(node.nodeType === Node.ELEMENT_NODE && NOT_DRAWN.has((node as Element).localName)));
    for (const node of drawn) group.appendChild(node);
    root.appendChild(group);
    if (quarter) {
      root.setAttribute("viewBox", `0 0 ${num(h)} ${num(w)}`);
      const width = root.getAttribute("width");
      const height = root.getAttribute("height");
      if (height !== null) root.setAttribute("width", height);
      else root.removeAttribute("width");
      if (width !== null) root.setAttribute("height", width);
      else root.removeAttribute("height");
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Stroke width

function scaleWidth(value: string, change: (width: number) => number): string | null {
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(value);
  if (!match) return null;
  const next = change(Number(match[1]));
  if (!Number.isFinite(next) || next < 0) return null;
  return `${num(next)}${match[2]}`;
}

/**
 * Changes every stroke-width in the file: in attributes, in style attributes and in <style>
 * rules. Strokes that use the default width of 1 are handled by setting the width on the root.
 * Returns the number of places that changed.
 */
export function changeStrokeWidth(source: string, mode: "multiply" | "set", amount: number): { svg: string; count: number } {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a stroke width of zero or more.");
  const change = (width: number) => (mode === "multiply" ? width * amount : amount);
  let count = 0;
  const svg = rewrite(source, (doc, root) => {
    let hasStroke = false;
    const declaration = /((?:^|[{;])\s*stroke-width\s*:\s*)([^;}!]+)/gi;
    const css = (text: string) =>
      text.replace(declaration, (whole: string, lead: string, value: string) => {
        const next = scaleWidth(value, change);
        if (next === null) return whole;
        count += 1;
        return `${lead}${next}`;
      });
    for (const el of elements(doc)) {
      const attr = el.getAttribute("stroke-width");
      if (attr !== null) {
        const next = scaleWidth(attr, change);
        if (next !== null) {
          el.setAttribute("stroke-width", next);
          count += 1;
        }
      }
      const stroke = el.getAttribute("stroke");
      if (stroke !== null && stroke.trim().toLowerCase() !== "none") hasStroke = true;
      const style = el.getAttribute("style");
      if (style) {
        if (/(^|;)\s*stroke\s*:\s*(?!none)/i.test(style)) hasStroke = true;
        const next = css(style);
        if (next !== style) el.setAttribute("style", next);
      }
      if (el.localName === "style" && el.textContent) {
        if (/[{;]\s*stroke\s*:\s*(?!none)/i.test(el.textContent)) hasStroke = true;
        const next = css(el.textContent);
        if (next !== el.textContent) el.textContent = next;
      }
    }
    if (count === 0 && !hasStroke) throw new Error("This SVG has no strokes to change.");
    // Strokes without a width of their own use the default of 1; a width on the root is inherited by all of
    // them. This also holds when other strokes do have a width: they used to be the only ones changed.
    if (hasStroke && !root.hasAttribute("stroke-width") && !/(^|;)\s*stroke-width\s*:/i.test(root.getAttribute("style") ?? "")) {
      root.setAttribute("stroke-width", num(change(1)));
      count += 1;
    }
  });
  return { svg, count };
}
