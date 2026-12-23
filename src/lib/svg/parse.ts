export const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

export type ParseOk = { ok: true; doc: XMLDocument; root: SVGSVGElement };
export type ParseError = { ok: false; message: string; line?: number; column?: number };

/**
 * Parses SVG markup with the browser's XML parser. The resulting document is inert: scripts in
 * it never run and nothing it references is fetched, so it is safe to inspect and rewrite as
 * long as its nodes are never inserted into the page.
 */
/** Decodes a file by its BOM or XML declaration; File.text() always assumes UTF-8. */
export function decodeSvgBytes(bytes: Uint8Array): string {
  let label = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) label = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) label = "utf-16be";
  else {
    const head = Array.from(bytes.subarray(0, 200), (b) => String.fromCharCode(b)).join("");
    const declared = /^(?:\xEF\xBB\xBF)?<\?xml[^>]*?encoding\s*=\s*["']([\w.:-]+)["']/i.exec(head);
    if (declared) label = declared[1];
  }
  let text: string;
  try {
    text = new TextDecoder(label).decode(bytes);
  } catch {
    text = new TextDecoder().decode(bytes);
  }
  // The text is saved as UTF-8 from here on, so the declaration has to say so.
  return text.replace(/^(\uFEFF?<\?xml[^>]*?encoding\s*=\s*)(["'])[^"']*\2/i, "$1$2UTF-8$2");
}

export function parseSvg(text: string): ParseOk | ParseError {
  if (text.trim() === "") return { ok: false, message: "There is no markup to read yet." };
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const failure = doc.getElementsByTagName("parsererror")[0];
  if (failure) {
    // Chromium puts the reason in a <div>; Firefox puts it straight in the element.
    const raw = (failure.querySelector("div")?.textContent ?? failure.textContent ?? "").trim();
    const position = /line\s+(?:number\s+)?(\d+)(?:,|\s+at)\s+column\s+(\d+)/i.exec(raw);
    const reason = raw
      .replace(/^XML Parsing Error:\s*/i, "")
      .replace(/^error on line \d+ at column \d+:\s*/i, "")
      .split(/\n|Location:/)[0]
      .trim();
    return {
      ok: false,
      message: reason ? reason.charAt(0).toUpperCase() + reason.slice(1) : "The markup is not well-formed XML.",
      line: position ? Number(position[1]) : undefined,
      column: position ? Number(position[2]) : undefined,
    };
  }
  const root = doc.documentElement;
  if (root.localName !== "svg") {
    return { ok: false, message: `The outermost element is <${root.nodeName}>, not <svg>.` };
  }
  if (root.namespaceURI !== SVG_NS) {
    return { ok: false, message: 'The <svg> element is missing xmlns="http://www.w3.org/2000/svg".' };
  }
  return { ok: true, doc: doc as XMLDocument, root: root as unknown as SVGSVGElement };
}

export function serializeSvg(doc: XMLDocument): string {
  return new XMLSerializer().serializeToString(doc);
}

/**
 * Markup copied out of an HTML page usually has no namespace declarations, which makes it
 * invalid as a standalone file. Adds the ones that are missing to the opening <svg> tag.
 */
export function normalizeInput(text: string): string {
  let svg = text.replace(/^\uFEFF/, "").trim();
  const open = /<svg(?=[\s>/])[^>]*>/i.exec(svg);
  if (!open) return svg;
  let tag = open[0];
  const insert = (declaration: string) => {
    tag = tag.replace(/^<svg/i, `<svg ${declaration}`);
  };
  if (/\sxlink:/.test(svg) && !/xmlns:xlink\s*=/.test(svg)) insert(`xmlns:xlink="${XLINK_NS}"`);
  if (!/\sxmlns\s*=/.test(tag)) insert(`xmlns="${SVG_NS}"`);
  if (tag !== open[0]) svg = svg.slice(0, open.index) + tag + svg.slice(open.index + open[0].length);
  return svg;
}

/** Guarantees the default namespace so that markup meant for inline use can still be previewed. */
export function ensureXmlns(svg: string): string {
  const open = /<svg(?=[\s>/])[^>]*>/i.exec(svg);
  if (!open || /\sxmlns\s*=/.test(open[0])) return svg;
  return svg.slice(0, open.index) + open[0].replace(/^<svg/i, `<svg xmlns="${SVG_NS}"`) + svg.slice(open.index + open[0].length);
}

/** True when the text looks like SVG markup rather than prose or another file type. */
export function looksLikeSvg(text: string): boolean {
  return /<svg[\s>]/i.test(text.slice(0, 20000));
}

// ---------------------------------------------------------------------------------------------
// Geometry of the root element

export type ViewBox = { x: number; y: number; width: number; height: number };

const UNIT_TO_PX: Record<string, number> = {
  "": 1,
  px: 1,
  pt: 4 / 3,
  pc: 16,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  in: 96,
  em: 16,
  rem: 16,
  ex: 8,
};

/** Converts an absolute length such as "24", "1.5em" or "10mm" to CSS pixels. */
export function parseLength(value: string | null): number | null {
  if (!value) return null;
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value);
  if (!match) return null;
  const factor = UNIT_TO_PX[match[2].toLowerCase()];
  if (factor === undefined) return null;
  const px = Number(match[1]) * factor;
  return Number.isFinite(px) && px > 0 ? px : null;
}

export function parseViewBox(value: string | null): ViewBox | null {
  if (!value) return null;
  const parts = value.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [x, y, width, height] = parts;
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

export type Dimensions = {
  /** Size in CSS pixels the image has when nothing else sizes it. */
  width: number;
  height: number;
  /** The declared viewBox, if there is a usable one. */
  viewBox: ViewBox | null;
  /** The viewBox, or the area the width and height describe when there is none. */
  box: ViewBox;
  hasWidth: boolean;
  hasHeight: boolean;
};

export function readDimensions(root: Element): Dimensions {
  const viewBox = parseViewBox(root.getAttribute("viewBox"));
  const w = parseLength(root.getAttribute("width"));
  const h = parseLength(root.getAttribute("height"));
  let width = w;
  let height = h;
  if (viewBox) {
    const ratio = viewBox.width / viewBox.height;
    if (width === null && height === null) {
      width = viewBox.width;
      height = viewBox.height;
    } else if (width === null) width = height! * ratio;
    else if (height === null) height = width / ratio;
  }
  width ??= 300;
  height ??= 150;
  return {
    width,
    height,
    viewBox,
    box: viewBox ?? { x: 0, y: 0, width, height },
    hasWidth: w !== null,
    hasHeight: h !== null,
  };
}

/** Shortest decimal text for a coordinate, with at most `digits` decimals. */
export function num(value: number, digits = 4): string {
  const rounded = Number(value.toFixed(digits));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/** So many decimals more than usual are worth writing, because the whole drawing is smaller than one unit. */
export const finerBy = (...sides: readonly number[]): number => Math.max(0, Math.ceil(-Math.log10(Math.max(...sides) || 1)));
