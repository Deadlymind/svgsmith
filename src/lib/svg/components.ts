/** Turns a file into the source of a React, Vue or Svelte component. */
import { normalizeColor } from "./color";
import { get, giveViewBox, readTree, set, walk, type XmlElement } from "./tree";

export type Framework = "react" | "vue" | "svelte";

export type ComponentOptions = {
  name: string;
  typescript: boolean;
  /** Hand what the caller passes on to the <svg>: class names, sizes, event handlers. */
  spreadProps: boolean;
  /** Fills and strokes follow the colour of the text around the icon. */
  currentColor: boolean;
  /** As large as the text around it, 1em, instead of a fixed size. */
  emSize: boolean;
};

/** "arrow-left.min.svg" becomes "ArrowLeftMin"; a name that starts with a digit gets an "Svg" prefix. */
export function componentName(fileName: string): string {
  const words = fileName
    .replace(/\.svg$/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("");
  if (name === "") return "SvgIcon";
  return /^[0-9]/.test(name) ? `Svg${name}` : name;
}

const nameOf = (text: string): string => (/^[A-Z][A-Za-z0-9]*$/.test(text) ? text : componentName(text));
export const componentFile = (options: ComponentOptions, framework: Framework): string =>
  `${nameOf(options.name)}.${framework === "react" ? (options.typescript ? "tsx" : "jsx") : framework}`;

const PAINT = /(^|;)(\s*(?:fill|stroke)\s*:\s*)([^;]+)/gi;

/** Colours that belong to the picture follow the text. A mask's white says how much shows, so it stays. */
function followText(element: XmlElement): void {
  if (element.name === "mask") return;
  for (const name of ["fill", "stroke"]) if (normalizeColor(get(element, name) ?? "")) set(element, name, "currentColor");
  const style = get(element, "style");
  if (style) set(element, "style", style.replace(PAINT, (whole, lead: string, property: string, value: string) => (normalizeColor(value) ? `${lead}${property}currentColor` : whole)));
  for (const child of element.children) if (typeof child !== "string") followText(child);
}

function prepare(svg: string, options: ComponentOptions): XmlElement {
  const root = readTree(svg);
  if (!root) throw new Error("Fix the markup first: it is not valid SVG.");
  if (!get(root, "xmlns")) root.attributes.unshift(["xmlns", "http://www.w3.org/2000/svg"]);
  // What only the drawing program understands means nothing to a component.
  const known = (name: string) => !name.includes(":") || /^(?:xlink|xml|xmlns):/.test(name);
  for (const element of walk(root)) {
    element.attributes = element.attributes.filter(([name]) => known(name) && !/^on/i.test(name) && (!name.startsWith("xmlns:") || name === "xmlns:xlink"));
    element.children = element.children.filter((child) => typeof child === "string" || (known(child.name) && child.name.toLowerCase() !== "script"));
  }
  if (options.currentColor) {
    followText(root);
    // Shapes that say nothing are black. They follow the text once the root says so.
    if (!get(root, "fill") && !/(^|;)\s*fill\s*:/i.test(get(root, "style") ?? "")) set(root, "fill", "currentColor");
  }
  if (options.emSize) {
    giveViewBox(root);
    set(root, "width", "1em");
    set(root, "height", "1em");
  }
  return root;
}

/** How a language writes attributes, texts and the contents of a <style>. */
type Dialect = { attribute: (name: string, value: string) => string; text: (text: string) => string; css: (text: string) => string };

/** One element per line, attributes on lines of their own when they get long. */
function print(element: XmlElement, depth: number, dialect: Dialect, more: string | null = null): string {
  const pad = "  ".repeat(depth);
  const attributes = element.attributes.map(([name, value]) => dialect.attribute(name, value));
  if (more) attributes.push(more);
  const flat = attributes.length ? ` ${attributes.join(" ")}` : "";
  if (!element.children.length) return pad.length + element.name.length + flat.length > 96 && attributes.length > 1 ? `${pad}<${element.name}\n${attributes.map((one) => `${pad}  ${one}`).join("\n")}\n${pad}/>` : `${pad}<${element.name}${flat} />`;
  // Between words every blank counts, so elements with text in them stay on one line.
  const inline = (child: XmlElement["children"][number]): string => (typeof child === "string" ? dialect.text(child.replace(/\s+/g, " ")) : print(child, 0, dialect));
  const isCss = element.name === "style" || element.name === "component";
  if (!isCss && element.children.some((child) => typeof child === "string")) return `${pad}<${element.name}${flat}>${element.children.map(inline).join("")}</${element.name}>`;
  const open = pad.length + element.name.length + flat.length > 96 && attributes.length > 1 ? `\n${attributes.map((one) => `${pad}  ${one}`).join("\n")}\n${pad}` : flat;
  const children = element.children.map((child) => (typeof child === "string" ? `${pad}  ${dialect.css(child.trim())}` : print(child, depth + 1, dialect)));
  return `${pad}<${element.name}${open}>\n${children.join("\n")}\n${pad}</${element.name}>`;
}

// ---------------------------------------------------------------------------------------------
// React

const RENAMED: Record<string, string> = { class: "className", tabindex: "tabIndex", crossorigin: "crossOrigin" };
const camel = (text: string) => text.replace(/[-:]+([a-zA-Z0-9])/g, (_, char: string) => char.toUpperCase());
const jsxName = (name: string) => (/^(?:data|aria)-/.test(name) ? name : (RENAMED[name.toLowerCase()] ?? camel(name)));
const jsxString = (value: string) => (/["&{}\\\n\r<>]/.test(value) ? `{${JSON.stringify(value)}}` : `"${value}"`);

function styleObject(css: string): string {
  const entries: string[] = [];
  for (const declaration of css.split(";")) {
    const at = declaration.indexOf(":");
    const [property, value] = [declaration.slice(0, at).trim(), declaration.slice(at + 1).trim()];
    if (at < 0 || !property || !value) continue;
    const key = property.startsWith("--") ? JSON.stringify(property) : camel(property.toLowerCase().replace(/^-ms-/, "ms-"));
    entries.push(`${key}: ${JSON.stringify(value)}`);
  }
  return `{{ ${entries.join(", ")} }}`;
}

const jsx: Dialect = {
  attribute: (name, value) => (name === "style" ? `style=${styleObject(value)}` : `${jsxName(name)}=${jsxString(value)}`),
  text: (text) => (/[{}<>&]/.test(text) ? `{${JSON.stringify(text)}}` : text),
  css: (text) => `{\`${text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${")}\`}`,
};

function react(root: XmlElement, options: ComponentOptions): string {
  const body = print(root, 2, jsx, options.spreadProps ? "{...props}" : null);
  const name = nameOf(options.name);
  const lines = options.typescript && options.spreadProps ? ['import type { SVGProps } from "react";', ""] : [];
  const params = options.spreadProps ? (options.typescript ? "props: SVGProps<SVGSVGElement>" : "props") : "";
  return [...lines, `export function ${name}(${params}) {`, "  return (", body, "  );", "}", "", `export default ${name};`, ""].join("\n");
}

// ---------------------------------------------------------------------------------------------
// Vue and Svelte take markup as it is, except for their own signs in it

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const quoted = (value: string) => `"${escaped(value).replace(/"/g, "&quot;")}"`;

function vue(root: XmlElement, options: ComponentOptions): string {
  // A <style> inside a template is dropped without a word. As a component by that name it stays.
  for (const element of walk(root)) {
    if (element.name !== "style") continue;
    element.name = "component";
    element.attributes.unshift([":is", "'style'"]);
  }
  const body = print(root, 1, {
    attribute: (name, value) => `${name}=${quoted(value)}`,
    text: (text) => escaped(text).replace(/\{\{/g, "{{ '{{' }}"),
    css: (text) => `{{ ${JSON.stringify(text).replace(/&/g, "\\u0026").replace(/</g, "\\u003c")} }}`,
  });
  const script = [`<script setup${options.typescript ? ' lang="ts"' : ""}>`, `defineOptions({ name: "${nameOf(options.name)}"${options.spreadProps ? "" : ", inheritAttrs: false"} });`, "</script>"];
  return [...script, "", "<template>", body, "</template>", ""].join("\n");
}

function svelte(root: XmlElement, options: ComponentOptions): string {
  const braces = (text: string) => text.replace(/[{}]/g, (brace) => `{"${brace}"}`);
  const body = print(
    root,
    0,
    { attribute: (name, value) => `${name}=${braces(quoted(value))}`, text: (text) => braces(escaped(text)), css: (text) => text },
    options.spreadProps ? "{...props}" : null,
  );
  if (!options.spreadProps) return `${body}\n`;
  const script = options.typescript
    ? ['<script lang="ts">', '  import type { SVGAttributes } from "svelte/elements";', "", "  const props: SVGAttributes<SVGSVGElement> = $props();", "</script>"]
    : ["<script>", "  const props = $props();", "</script>"];
  return [...script, "", body, ""].join("\n");
}

const writers = { react, vue, svelte };

export const toComponent = (svg: string, framework: Framework, options: ComponentOptions): string => writers[framework](prepare(svg, options), options);
