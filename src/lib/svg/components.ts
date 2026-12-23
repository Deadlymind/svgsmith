/** Turns a file into the source of a React, Vue or Svelte component. */
import { readDeclarations } from "./css";
import { followText } from "./follow";
import { moveIn, plainNames } from "./house";
import { applyChanges, readMarkup } from "./markup";
import { get, giveViewBox, readTree, set, walk, type XmlElement, type XmlNode } from "./tree";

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

function prepare(svg: string, options: ComponentOptions): XmlElement {
  const own = nameOf(options.name);
  const drawn = readMarkup(plainNames(svg));
  const markup = drawn && options.currentColor ? readMarkup(applyChanges(drawn.source, followText(drawn))) : drawn;
  // Every optimised file calls its first gradient "a". Two of them on one page would take each other's.
  const home = markup && moveIn(markup, { prefix: `${own}-`, root: "svg", finds: `[data-svg="${own}"]`, all: false });
  const root = markup && home && readTree(applyChanges(markup.source, home.changes));
  if (!root) throw new Error("Fix the markup first: it is not valid SVG.");
  if (home.found) set(root, "data-svg", own);
  if (!get(root, "xmlns")) root.attributes.unshift(["xmlns", "http://www.w3.org/2000/svg"]);
  // What only the drawing program understands means nothing to a component.
  const known = (name: string) => !name.includes(":") || /^(?:xlink|xml|xmlns):/.test(name);
  for (const element of walk(root)) {
    element.attributes = element.attributes.filter(([name]) => known(name) && !/^on/i.test(name) && (!name.startsWith("xmlns:") || name === "xmlns:xlink"));
    element.children = element.children.filter((child) => typeof child === "string" || (known(child.name) && !/^(?:script|metadata)$/i.test(child.name)));
  }
  if (options.emSize) {
    giveViewBox(root);
    set(root, "width", "1em");
    set(root, "height", "1em");
  }
  return root;
}

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const quoted = (value: string) => `"${escaped(value).replace(/"/g, "&quot;")}"`;

/** How a language writes attributes, texts and the contents of a <style>. */
type Dialect = {
  attributes: (element: XmlElement) => string[];
  text: (text: string) => string;
  /** A text in which every blank counts. All three languages would tidy it up. */
  exact: (text: string) => string;
  css: (text: string) => string;
  /** Blanks at the beginning and the end of an element get lost. */
  trims?: boolean;
};

const FLOWS = new Set(["text", "tspan", "textPath", "foreignObject", "title", "desc"]);
const keepsBlanks = (element: XmlElement, before: boolean): boolean => {
  if (element.name === "pre") return true;
  const own = /white-space:\s*([\w-]+)/i.exec(get(element, "style") ?? "")?.[1] ?? get(element, "white-space");
  if (own) return /^(?:pre|break-spaces)/i.test(own);
  const space = get(element, "xml:space");
  return space ? space === "preserve" : before;
};

/** One element per line, attributes on lines of their own when they get long. */
function print(element: XmlElement, depth: number, dialect: Dialect, { more = "", blanks = false, flow = false } = {}): string {
  const pad = "  ".repeat(depth);
  const attributes = dialect.attributes(element);
  if (more) attributes.push(more);
  const flat = attributes.length ? ` ${attributes.join(" ")}` : "";
  if (!element.children.length) return pad.length + element.name.length + flat.length > 96 && attributes.length > 1 ? `${pad}<${element.name}\n${attributes.map((one) => `${pad}  ${one}`).join("\n")}\n${pad}/>` : `${pad}<${element.name}${flat} />`;
  const kept = keepsBlanks(element, blanks);
  const inline = (child: XmlNode, index: number): string => {
    if (typeof child !== "string") return print(child, 0, dialect, { blanks: kept, flow: true });
    const text = kept ? child.replace(/\r\n?/g, "\n") : child.replace(/\s+/g, " ");
    const lost = kept ? /^\s|\s\s|\n|\s$/.test(text) : dialect.trims && ((index === 0 && text[0] === " ") || (index === element.children.length - 1 && text.endsWith(" ")));
    return lost ? dialect.exact(text) : dialect.text(text);
  };
  // Between words every blank counts, so elements with text in them stay on one line.
  const isCss = element.name === "style" || element.name === "component";
  if (!isCss && (flow || FLOWS.has(element.name) || element.children.some((child) => typeof child === "string"))) return `${pad}<${element.name}${flat}>${element.children.map(inline).join("")}</${element.name}>`;
  const open = pad.length + element.name.length + flat.length > 96 && attributes.length > 1 ? `\n${attributes.map((one) => `${pad}  ${one}`).join("\n")}\n${pad}` : flat;
  const children = element.children.map((child) => (typeof child === "string" ? `${pad}  ${dialect.css(child.trim())}` : print(child, depth + 1, dialect, { blanks: kept })));
  return `${pad}<${element.name}${open}>\n${children.join("\n")}\n${pad}</${element.name}>`;
}

// ---------------------------------------------------------------------------------------------
// React

const RENAMED: Record<string, string> = { class: "className", tabindex: "tabIndex", crossorigin: "crossOrigin", hreflang: "hrefLang", referrerpolicy: "referrerPolicy" };
const camel = (text: string) => text.replace(/[-:]+([a-zA-Z0-9])/g, (_, char: string) => char.toUpperCase());
const jsxName = (name: string) => (/^(?:data|aria)-/.test(name) ? name : (RENAMED[name.toLowerCase()] ?? camel(name)));
const jsxString = (value: string) => (/["&{}\\\n\r<>]/.test(value) ? `{${JSON.stringify(value)}}` : `"${value}"`);

/** What React's types allow on an SVG element. The rest works as well, but TypeScript wants it said in another way. */
const TYPED = new Set(
  "id lang max media min role color height width target type className crossOrigin enableBackground focusable accumulate additive alignmentBaseline amplitude attributeName attributeType azimuth baseFrequency baselineShift begin bias by calcMode clip clipPath clipPathUnits clipRule colorInterpolation colorInterpolationFilters colorRendering cursor cx cy d diffuseConstant direction display divisor dominantBaseline dur dx dy edgeMode elevation end exponent fill fillOpacity fillRule filter filterUnits floodColor floodOpacity fontFamily fontSize fontSizeAdjust fontStretch fontStyle fontVariant fontWeight from fx fy gradientTransform gradientUnits href imageRendering in in2 intercept k1 k2 k3 k4 kernelMatrix kernelUnitLength keyPoints keySplines keyTimes lengthAdjust letterSpacing lightingColor limitingConeAngle markerEnd markerHeight markerMid markerStart markerUnits markerWidth mask maskContentUnits maskUnits method mode numOctaves offset opacity operator order orient origin overflow paintOrder path pathLength patternContentUnits patternTransform patternUnits pointerEvents points pointsAtX pointsAtY pointsAtZ preserveAlpha preserveAspectRatio primitiveUnits r radius refX refY repeatCount repeatDur requiredExtensions requiredFeatures restart result rotate rx ry scale seed shapeRendering slope spacing specularConstant specularExponent spreadMethod startOffset stdDeviation stitchTiles stopColor stopOpacity stroke strokeDasharray strokeDashoffset strokeLinecap strokeLinejoin strokeMiterlimit strokeOpacity strokeWidth surfaceScale systemLanguage tableValues targetX targetY textAnchor textDecoration textLength textRendering to transform unicodeBidi values vectorEffect version viewBox visibility wordSpacing writingMode x x1 x2 xChannelSelector xlinkHref xlinkRole xlinkShow xlinkTitle xlinkType xmlBase xmlLang xmlSpace xmlns xmlnsXlink y y1 y2 yChannelSelector z zoomAndPan".split(" "),
);
/** <a>, <title> and <style> are the ones of HTML to TypeScript. */
const TYPED_IN_HTML = new Set("id lang role className href hrefLang target rel download referrerPolicy type media title".split(" "));
const HTML = new Set(["a", "title", "style"]);
/** React takes these for its own. */
const TAKEN = /^(?:key|ref|children|dangerouslySetInnerHTML|suppress\w+|default\w+|innerHTML)$/i;
const WORDS: Record<string, RegExp> = {
  strokeLinecap: /^(?:butt|round|square|inherit)$/,
  strokeLinejoin: /^(?:miter|round|bevel|inherit)$/,
  fillRule: /^(?:nonzero|evenodd|inherit)$/,
  textAnchor: /^(?:start|middle|end|inherit)$/,
  colorInterpolationFilters: /^(?:auto|sRGB|linearRGB|inherit)$/,
  additive: /^(?:replace|sum)$/,
  accumulate: /^(?:none|sum)$/,
  crossOrigin: /^(?:anonymous|use-credentials)$/,
  focusable: /^(?:true|false|auto)$/,
  preserveAlpha: /^(?:true|false)$/,
  alignmentBaseline: /^(?:auto|baseline|(?:text-)?(?:before|after)-edge|middle|central|ideographic|alphabetic|hanging|mathematical|inherit)$/,
  dominantBaseline: /^(?:auto|use-script|no-change|reset-size|ideographic|alphabetic|hanging|mathematical|central|middle|text-(?:before|after)-edge|inherit)$/,
};
/** These became attributes after React had written its list. As a style they do the same, once their numbers have a unit. */
const AS_STYLE = /^(?:transform-origin|mask-type|white-space|text-overflow)$/;
const withUnits = (value: string) => value.replace(/(?<![\w.%-])[+-]?(?:\d+\.?\d*|\.\d+)(?![\w.%])/g, "$&px");

function styleOf(css: string): string {
  const own: string[] = [];
  const plain: string[] = [];
  for (const [property, { value }] of readDeclarations(css)) {
    if (property.startsWith("--")) own.push(`${JSON.stringify(property)}: ${JSON.stringify(value)}`);
    // Notes of drawing programs, which no browser reads.
    else if (!/^-(?!webkit-|moz-|ms-)|^enable-background$/.test(property)) plain.push(`${camel(property.replace(/^-ms-/, "ms-"))}: ${JSON.stringify(value)}`);
  }
  return [...(own.length ? [`...{ ${own.join(", ")} }`] : []), ...plain].join(", ");
}

const jsx: Dialect = {
  attributes: (element) => {
    const out: string[] = [];
    const untyped: string[] = [];
    const typed = HTML.has(element.name) ? TYPED_IN_HTML : TYPED;
    const style = [...element.attributes.filter(([name]) => AS_STYLE.test(name)).map(([name, value]) => `${name}:${withUnits(value)}`), get(element, "style")].filter(Boolean).join(";");
    for (const [name, value] of element.attributes) {
      const prop = jsxName(name);
      if (name === "style" || AS_STYLE.test(name) || TAKEN.test(prop)) continue;
      if (prop === "tabIndex" && Number.isInteger(Number(value))) out.push(`tabIndex={${Number(value)}}`);
      else if (/^(?:data|aria)-/.test(prop) || (typed.has(prop) && (WORDS[prop]?.test(value) ?? true))) out.push(`${prop}=${jsxString(value)}`);
      else {
        const key = TYPED.has(prop) ? prop : name;
        untyped.push(`${/^[a-z]+$/i.test(key) ? key : JSON.stringify(key)}: ${JSON.stringify(value)}`);
      }
    }
    const written = style && styleOf(style);
    if (written) out.push(`style={{ ${written} }}`);
    if (untyped.length) out.push(`{...{ ${untyped.join(", ")} }}`);
    if (element.html) out.push(`dangerouslySetInnerHTML={{ __html: ${JSON.stringify(element.html)} }}`);
    return out;
  },
  text: (text) => (/[{}<>&]/.test(text) ? `{${JSON.stringify(text)}}` : text),
  exact: (text) => `{${JSON.stringify(text)}}`,
  css: (text) => `{\`${text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${")}\`}`,
};

const VOID = /^(?:area|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;
const asHtml = (node: XmlNode, raw = false): string => {
  if (typeof node === "string") return raw ? node : escaped(node);
  const attributes = node.attributes.filter(([name]) => name !== "xmlns").map(([name, value]) => ` ${name}=${quoted(value)}`);
  return `<${node.name}${attributes.join("")}>${VOID.test(node.name) ? "" : `${node.children.map((child) => asHtml(child, node.name === "style")).join("")}</${node.name}>`}`;
};

function react(root: XmlElement, options: ComponentOptions): string {
  // HTML has names, blanks and elements of its own that JSX knows only in part. As one text it stays what it is.
  for (const element of walk(root)) {
    if (element.name !== "foreignObject" || !element.children.length) continue;
    element.html = element.children.map((child) => asHtml(child)).join("");
    element.children = [];
  }
  const body = print(root, 2, jsx, { more: options.spreadProps ? "{...props}" : "" });
  const name = nameOf(options.name);
  const lines = options.typescript && options.spreadProps ? ['import type { SVGProps } from "react";', ""] : [];
  const params = options.spreadProps ? (options.typescript ? "props: SVGProps<SVGSVGElement>" : "props") : "";
  return [...lines, `export function ${name}(${params}) {`, "  return (", body, "  );", "}", "", `export default ${name};`, ""].join("\n");
}

// ---------------------------------------------------------------------------------------------
// Vue and Svelte take markup as it is, except for their own signs in it

function vue(root: XmlElement, options: ComponentOptions): string {
  // A <style> inside a template is dropped without a word. As a component by that name it stays.
  for (const element of walk(root)) {
    if (element.name !== "style") continue;
    element.name = "component";
    element.attributes.unshift([":is", "'style'"]);
  }
  const said = (text: string) => `{{ ${JSON.stringify(text).replace(/&/g, "\\u0026").replace(/</g, "\\u003c")} }}`;
  const body = print(root, 1, {
    attributes: ({ attributes }) => attributes.map(([name, value]) => `${name}=${quoted(value)}`),
    text: (text) => escaped(text).replace(/\{\{/g, "{{ '{{' }}"),
    exact: said,
    css: said,
  });
  const script = [`<script setup${options.typescript ? ' lang="ts"' : ""}>`, `defineOptions({ name: "${nameOf(options.name)}"${options.spreadProps ? "" : ", inheritAttrs: false"} });`, "</script>"];
  return [...script, "", "<template>", body, "</template>", ""].join("\n");
}

function svelte(root: XmlElement, options: ComponentOptions): string {
  const braces = (text: string) => text.replace(/[{}]/g, (brace) => `{"${brace}"}`);
  const body = print(
    root,
    0,
    { attributes: ({ attributes }) => attributes.map(([name, value]) => `${name}=${braces(quoted(value))}`), text: (text) => braces(escaped(text)), exact: (text) => `{${JSON.stringify(text)}}`, css: (text) => text, trims: true },
    { more: options.spreadProps ? "{...props}" : "" },
  );
  if (!options.spreadProps) return `${body}\n`;
  const script = options.typescript
    ? ['<script lang="ts">', '  import type { SVGAttributes } from "svelte/elements";', "", "  const props: SVGAttributes<SVGSVGElement> = $props();", "</script>"]
    : ["<script>", "  const props = $props();", "</script>"];
  return [...script, "", body, ""].join("\n");
}

const writers = { react, vue, svelte };

export const toComponent = (svg: string, framework: Framework, options: ComponentOptions): string => writers[framework](prepare(svg, options), options);
