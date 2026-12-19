import { toCurrentColor } from "./edit";
import { ensureXmlns, parseSvg } from "./parse";

// ---------------------------------------------------------------------------------------------
// Data URIs

export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * Percent-encodes only what a data: URI needs. The result is far shorter than base64 and
 * compresses better. Double quotes become single quotes when that is safe, so the URI can sit
 * inside url("…") or src="…" without escaping.
 */
export function toUrlEncoded(svg: string): string {
  // Inside <text> the space between two tags is a space between two words: keep it there.
  const hasText = /<text[\s>]/i.test(svg);
  let text = (hasText ? svg : svg.replace(/>\s+</g, "><")).replace(/\s+/g, " ").trim();
  // Quotes are swapped only when none of them is part of the visible text.
  if (!text.includes("'") && !/>[^<]*"[^<]*</.test(text)) text = text.replace(/"/g, "'");
  return encodeURIComponent(text)
    .replace(/%20/g, " ")
    .replace(/%3D/g, "=")
    .replace(/%3A/g, ":")
    .replace(/%2F/g, "/")
    .replace(/%2C/g, ",")
    .replace(/%3B/g, ";")
    .replace(/%27/g, "'")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
}

export type DataUriEncoding = "url" | "base64";

export function dataUri(svg: string, encoding: DataUriEncoding): string {
  const standalone = ensureXmlns(svg);
  return encoding === "base64" ? `data:image/svg+xml;base64,${toBase64(standalone)}` : `data:image/svg+xml,${toUrlEncoded(standalone)}`;
}

export function cssBackground(svg: string, encoding: DataUriEncoding): string {
  return `background-image: url("${dataUri(svg, encoding)}");`;
}

export function imgTag(svg: string, encoding: DataUriEncoding, width: number, height: number): string {
  const round = (n: number) => String(Math.round(n * 100) / 100);
  return `<img src="${dataUri(svg, encoding)}" alt="" width="${round(width)}" height="${round(height)}">`;
}

// ---------------------------------------------------------------------------------------------
// React component

export type JsxOptions = {
  name: string;
  typescript: boolean;
  /** Spread the component's props onto the root <svg>. */
  spreadProps: boolean;
  /** Replace fills and strokes with currentColor so the icon follows the text colour. */
  currentColor: boolean;
  /** Size the icon with the font: width and height of 1em instead of fixed pixels. */
  emSize: boolean;
};

/** "arrow-left.min.svg" becomes "ArrowLeftMin"; a name that starts with a digit gets an "Svg" prefix. */
export function componentName(fileName: string): string {
  const words = fileName
    .replace(/\.svg$/i, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const name = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
  if (name === "") return "SvgIcon";
  return /^[0-9]/.test(name) ? `Svg${name}` : name;
}

const KEPT_PREFIXES = new Set(["xlink", "xml"]);
const RENAMED: Record<string, string> = { class: "className", tabindex: "tabIndex", crossorigin: "crossOrigin" };

function camel(text: string): string {
  return text.replace(/[-:]+([a-zA-Z0-9])/g, (_m, c: string) => c.toUpperCase());
}

function jsxAttributeName(name: string): string | null {
  if (name === "xmlns") return name;
  if (name.startsWith("xmlns:")) return name === "xmlns:xlink" ? "xmlnsXlink" : null;
  if (/^on/i.test(name)) return null;
  if (name.includes(":")) return KEPT_PREFIXES.has(name.split(":")[0]) ? camel(name) : null;
  if (/^(?:data|aria)-/.test(name)) return name;
  return RENAMED[name.toLowerCase()] ?? camel(name);
}

function jsxString(value: string): string {
  return /["&{}\\\n\r<>]/.test(value) ? `{${JSON.stringify(value)}}` : `"${value}"`;
}

function styleObject(css: string): string {
  const entries: string[] = [];
  for (const declaration of css.split(";")) {
    const at = declaration.indexOf(":");
    if (at < 0) continue;
    const property = declaration.slice(0, at).trim();
    const value = declaration.slice(at + 1).trim();
    if (!property || !value) continue;
    const key = property.startsWith("--")
      ? JSON.stringify(property)
      : camel(property.toLowerCase().replace(/^-ms-/, "ms-")).replace(/^-?([a-z])/, (m, c: string) => (m.startsWith("-") ? c.toUpperCase() : c));
    entries.push(`${key}: ${JSON.stringify(value)}`);
  }
  return `{{ ${entries.join(", ")} }}`;
}

function jsxElement(el: Element, depth: number, rootExtra: string | null): string {
  const pad = "  ".repeat(depth);
  const attrs: string[] = [];
  for (const attr of Array.from(el.attributes)) {
    const name = jsxAttributeName(attr.name);
    if (name === null) continue;
    attrs.push(name === "style" ? `style=${styleObject(attr.value)}` : `${name}=${jsxString(attr.value)}`);
  }
  if (rootExtra) attrs.push(rootExtra);

  const children: string[] = [];
  if (el.localName === "style") {
    const css = (el.textContent ?? "").trim();
    if (css) children.push(`${pad}  {\`${css.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${")}\`}`);
  } else {
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const child = node as Element;
        // Editor elements such as <sodipodi:namedview> mean nothing to React.
        if (child.prefix && child.namespaceURI !== el.ownerDocument.documentElement.namespaceURI) continue;
        children.push(jsxElement(child, depth + 1, null));
      } else if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        const text = (node.textContent ?? "").replace(/\s+/g, " ");
        if (text.trim() === "") continue;
        children.push(`${pad}  ${/[{}<>&]/.test(text) ? `{${JSON.stringify(text)}}` : text.trim()}`);
      }
    }
  }

  const tag = el.localName;
  const flat = attrs.length ? ` ${attrs.join(" ")}` : "";
  const open = pad.length + tag.length + flat.length > 96 && attrs.length > 1 ? `\n${attrs.map((a) => `${pad}  ${a}`).join("\n")}\n${pad}` : flat;
  // A lone piece of text stays on the line of its element: <title>Logo</title>.
  const onlyText = el.localName !== "style" && el.children.length === 0 && children.length === 1;
  if (onlyText && !open.includes("\n")) return `${pad}<${tag}${open}>${children[0].trim()}</${tag}>`;
  if (children.length === 0) return `${pad}<${tag}${open}${open.endsWith(pad) && open.includes("\n") ? "" : " "}/>`;
  return `${pad}<${tag}${open}>\n${children.join("\n")}\n${pad}</${tag}>`;
}

/** Turns SVG markup into the source of a React component. */
export function toReactComponent(svg: string, options: JsxOptions): string {
  const markup = options.currentColor ? toCurrentColor(ensureXmlns(svg)).svg : ensureXmlns(svg);
  const parsed = parseSvg(markup);
  if (!parsed.ok) throw new Error(parsed.message);
  const root = parsed.root;
  if (options.emSize) {
    if (!root.hasAttribute("viewBox")) {
      const w = root.getAttribute("width");
      const h = root.getAttribute("height");
      if (w && h && /^[\d.]+(px)?$/.test(w) && /^[\d.]+(px)?$/.test(h)) root.setAttribute("viewBox", `0 0 ${parseFloat(w)} ${parseFloat(h)}`);
    }
    root.setAttribute("width", "1em");
    root.setAttribute("height", "1em");
  }
  const name = /^[A-Z][A-Za-z0-9]*$/.test(options.name) ? options.name : componentName(options.name);
  const body = jsxElement(root, 2, options.spreadProps ? "{...props}" : null);
  const lines: string[] = [];
  if (options.typescript && options.spreadProps) lines.push('import type { SVGProps } from "react";', "");
  const params = options.spreadProps ? (options.typescript ? "props: SVGProps<SVGSVGElement>" : "props") : "";
  lines.push(`export function ${name}(${params}) {`, "  return (", body, "  );", "}", "", `export default ${name};`, "");
  return lines.join("\n");
}
