import { gzipSync } from "fflate";
import type { Config, PluginConfig } from "svgo/browser";
import { attribute, readMarkup } from "./markup";
import { PLUGINS, type Settings } from "./plugins";

/** What is needed of SVGO. The browser gets it in a worker, the tests and the build import it themselves. */
export type Optimize = (typeof import("svgo/browser"))["optimize"];

export type Sizes = { raw: number; gzip: number };

const encoder = new TextEncoder();

export function measure(text: string): Sizes {
  const bytes = encoder.encode(text);
  // Level 9 mirrors what a build pipeline or CDN does with static files; very large inputs use a faster level.
  return { raw: bytes.length, gzip: gzipSync(bytes, { level: bytes.length > 2_000_000 ? 6 : 9 }).length };
}

/** Length of a text in bytes once it is saved as UTF-8. */
export function bytesOf(text: string): number {
  let bytes = text.length;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    // Half of a pair counts two, so that both together make the four bytes they take.
    if (code > 0x7f) bytes += code > 0x7ff && (code < 0xd800 || code > 0xdfff) ? 2 : 1;
  }
  return bytes;
}

// ---------------------------------------------------------------------------------------------
// The recipe

const COORDINATES = new Set(["convertPathData", "convertTransform", "cleanupListOfValues", "convertShapeToPath", "mergePaths"]);

type XastNode = {
  type: string;
  name: string;
  value: string;
  attributes: Record<string, string | undefined>;
  children: XastNode[];
  data: { doctype: string };
};

const custom = (name: string, fn: unknown) => ({ name, fn }) as unknown as PluginConfig;

// SVGO's removeUnknownsAndDefaults deletes the SVG 2 href of <a>, and with it the link. Hide it for that one plugin.
const HIDE_LINKS = custom("hideLinks", () => ({
  element: {
    enter: ({ name, attributes }: XastNode) => {
      if (name !== "a" || attributes.href === undefined) return;
      attributes["data-svgsmith-href"] = attributes.href;
      delete attributes.href;
    },
  },
}));
const SHOW_LINKS = custom("showLinks", () => ({
  element: {
    enter: ({ attributes }: XastNode) => {
      const href = attributes["data-svgsmith-href"];
      if (href === undefined) return;
      delete attributes["data-svgsmith-href"];
      attributes.href = href;
    },
  },
}));

/** What the recipe has to know about the file. */
export type Hints = {
  /** Ids that aria-labelledby or aria-describedby point at: they must survive the id clean-up. */
  keepIds: string[];
  /** Private namespaces of drawing programs that SVGO has never heard of. */
  editors: string[];
  /** The file has rules for hover or for screen sizes. They would lose against styles moved into the elements. */
  conditional: boolean;
};

const NO_HINTS: Hints = { keepIds: [], editors: [], conditional: false };
/** Namespaces that mean something to a browser, or belong to the <metadata> that has a switch of its own. */
const SHARED = /w3\.org|purl\.org|creativecommons\.org|web\.resource\.org/;

export function hintsOf(source: string): Hints {
  const markup = readMarkup(source);
  if (!markup) return NO_HINTS;
  const keepIds = markup.tags.flatMap((tag) => `${attribute(tag, "aria-labelledby") ?? ""} ${attribute(tag, "aria-describedby") ?? ""}`.split(/\s+/).filter(Boolean));
  const editors = markup.root.attributes.flatMap(({ name, value }) => (name.startsWith("xmlns:") && value && !SHARED.test(value) ? [value] : []));
  return { keepIds, editors, conditional: /<style[\s>][\s\S]*?(?:@media\b|:(?:hover|focus|active|target)\b)[\s\S]*?<\/style>/i.test(source) };
}

/** The switched on steps as SVGO wants them, each followed by `after` when that is given. */
export function buildConfig(settings: Settings, hints: Hints = NO_HINTS, after?: (id: string) => PluginConfig): Config {
  const plugins: PluginConfig[] = [];
  for (const { id } of PLUGINS) {
    if (!settings.plugins[id] || (id === "inlineStyles" && hints.conditional)) continue;
    const add = (params?: object) => plugins.push({ name: id, params } as PluginConfig);
    // The precision is for coordinates. Given to every plugin at once it also rounded opacity, stroke width
    // and gradient offsets: at 0 a group with opacity .4 was deleted as invisible.
    if (COORDINATES.has(id)) add({ floatPrecision: settings.precision });
    else if (id === "cleanupNumericValues") add({ floatPrecision: Math.max(settings.precision, 3) });
    else if (id === "removeUnknownsAndDefaults") {
      plugins.push(HIDE_LINKS);
      add({ keepRoleAttr: true });
      plugins.push(SHOW_LINKS);
    } else if (id === "cleanupIds") add({ preserve: hints.keepIds });
    else if (id === "removeEditorsNSData") add({ additionalNamespaces: hints.editors });
    else add();
    if (after) plugins.push(after(id));
  }
  return { multipass: settings.multipass, plugins, js2svg: settings.pretty ? { pretty: true, indent: 2 } : { pretty: false } };
}

// ---------------------------------------------------------------------------------------------
// Measuring every step

/** Bytes a character takes beyond its own length when it is written as &amp; and so on. */
const extra = (text: string, entities: RegExp): number => {
  let more = 0;
  for (const [char] of text.matchAll(entities)) more += char === "&" ? 4 : char === '"' || char === "'" ? 5 : 3;
  return more;
};

/** How long the file would be if SVGO wrote it down now. Follows lib/stringifier.js, a test holds the two together. */
function sizeOf(node: XastNode): number {
  let size = 0;
  for (const child of node.children) {
    if (child.type === "element") {
      const name = bytesOf(child.name);
      size += name + (child.children.length ? name + 5 + sizeOf(child) : 3);
      for (const [key, value] of Object.entries(child.attributes)) {
        size += 1 + bytesOf(key);
        if (value !== undefined) size += 3 + bytesOf(String(value)) + extra(String(value), /[&"<>]/g);
      }
    } else if (child.type === "text") size += bytesOf(child.value) + extra(child.value, /[&'"<>]/g);
    else if (child.type === "comment") size += 7 + bytesOf(child.value);
    else if (child.type === "cdata") size += 12 + bytesOf(child.value);
    else if (child.type === "instruction") size += 5 + bytesOf(child.name) + bytesOf(child.value);
    else if (child.type === "doctype") size += 10 + bytesOf(child.data.doctype);
  }
  return size;
}

/**
 * What one step took off, in bytes. Besides the ids of the plugins there are "clean" for what the
 * sanitiser removed, "blanks" for the gaps between the elements and "pretty" for the line breaks the
 * readable output puts back. Negative when a step made the file longer to give a later one its chance.
 */
export type Step = { id: string; saved: number };

export type Run = { output: string; steps: Step[] };

/** Runs SVGO once and notes the size of the file after every step on the way. All steps add up to the whole saving. */
export function run(optimize: Optimize, source: string, settings: Settings): Run {
  const saved = new Map<string, number>();
  let last = bytesOf(source);
  const note = (id: string, size: number) => {
    saved.set(id, (saved.get(id) ?? 0) + last - size);
    last = size;
  };
  const scale = (id: string) => custom(`weigh-${id}`, (root: XastNode) => note(id, sizeOf(root)));
  const config = buildConfig(settings, hintsOf(source), scale);
  config.plugins?.unshift(scale("blanks"));
  const output = optimize(source, config).data;
  note("pretty", bytesOf(output));
  return { output, steps: [...saved].flatMap(([id, bytes]) => (bytes === 0 ? [] : [{ id, saved: bytes }])) };
}
