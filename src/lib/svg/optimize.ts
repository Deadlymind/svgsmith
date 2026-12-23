import { freeBlanks, guardBlanks, guardsIn } from "./blanks";
import { readMarkup } from "./markup";
import type { Settings } from "./plugins";
import { buildConfig } from "./recipe";
import { type Reason, traitsOf } from "./traits";
import { custom, eachElement, type XastNode } from "./xast";

/** What is needed of SVGO. The browser gets it in a worker, the tests and the build import it themselves. */
export type Optimize = (typeof import("svgo/browser"))["optimize"];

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
    } else if (child.type === "text") size += bytesOf(child.value) - guardsIn(child.value) + extra(child.value, /[&'"<>]/g);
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

/** Whole elements that a step took out because nothing shows them, or because its switch says so. A speck is a shape that rounding left without a size. */
export type Kind = "symbol" | "shape" | "speck" | "text" | "image" | "link" | "title";
export type Taken = Partial<Record<Kind, number>>;

export type Run = {
  output: string;
  steps: Step[];
  /** Steps that are switched on but would have broken this file, with the reason. */
  left: [id: string, reason: Reason][];
  /** The file is animated: a picture of it shows its first moment only. */
  moving: boolean;
  taken: Taken;
  /** The steps that took them, apart from the rounding. */
  takers: string[];
  /** Decimals that were kept on top of the chosen ones, because the drawing is tiny or enlarged later. */
  finer: number;
};

const TAKES = new Set(["removeUselessDefs", "removeUnknownsAndDefaults", "removeEditorsNSData", "removeHiddenElems", "removeOffCanvasPaths", "removeRasterImages", "removeTitle"]);
const KINDS: Record<string, Kind> = { symbol: "symbol", text: "text", flowRoot: "text", image: "image", a: "link", title: "title", ...Object.fromEntries(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "use"].map((name) => [name, "shape"])) };

function census(root: XastNode): Map<XastNode, Kind> {
  const found = new Map<XastNode, Kind>();
  eachElement(root, (element) => {
    const kind = KINDS[element.name];
    if (kind) found.set(element, kind);
  });
  return found;
}

/** Nothing of the shape is left to draw: a size is zero, or the outline ends where it begins. */
function isFlat({ name, attributes }: XastNode): boolean {
  if (name === "path") return !/m[^a-z]*[a-z]/i.test(attributes.d ?? "");
  return (name === "rect" ? ["width", "height"] : name === "circle" ? ["r"] : name === "ellipse" ? ["rx", "ry"] : []).some((side) => attributes[side] !== undefined && Number.parseFloat(attributes[side]) === 0);
}

/** Runs SVGO once and notes the size of the file after every step on the way. All steps add up to the whole saving. `tell` hears which step begins. */
export function run(optimize: Optimize, source: string, settings: Settings, tell?: (id: string) => void): Run {
  const traits = traitsOf(source);
  const markup = source.includes("foreignObject") ? readMarkup(source) : null;
  const guarded = markup ? guardBlanks(markup, settings.pretty) : source;
  const start = bytesOf(source);

  const once = (skip: string[]) => {
    const saved = new Map<string, number>();
    const taken: Taken = {};
    const takers = new Set<string>();
    /** Shapes that had no size from the start. */
    let flat: Set<XastNode> | null = null;
    let last = start;
    const note = (id: string, size: number) => {
      saved.set(id, (saved.get(id) ?? 0) + last - size);
      last = size;
    };
    let before = new Map<XastNode, Kind>();
    const weigh = (id: string) => custom("weigh", (root) => note(id, sizeOf(root)));
    const config = buildConfig(skip.length ? { ...settings, plugins: { ...settings.plugins, ...Object.fromEntries(skip.map((id) => [id, false])) } } : settings, traits, (id, steps) => {
      const begin = tell ? [custom("tell", () => tell(id))] : [];
      if (!TAKES.has(id)) return [...begin, ...steps, weigh(id)];
      const first = custom("census", (root) => void (before = census(root)));
      const second = custom("census", (root) => {
        const now = census(root);
        for (const [element, kind] of before) {
          if (now.has(element)) continue;
          const lost = kind === "shape" && isFlat(element) && !flat?.has(element);
          taken[lost ? "speck" : kind] = (taken[lost ? "speck" : kind] ?? 0) + 1;
          if (!lost) takers.add(id);
        }
      });
      return [...begin, first, ...steps, second, weigh(id)];
    });
    const look = custom("look", (root) => {
      flat ??= new Set([...census(root).keys()].filter(isFlat));
    });
    config.plugins?.unshift(look, weigh("blanks"));
    const output = freeBlanks(optimize(guarded, config).data);
    note("pretty", bytesOf(output));
    return { output, saved, taken, takers: [...takers] };
  };

  let made = once([]);
  // Shapes that are repeated only a few times cost more as references than as copies.
  if ((made.saved.get("reusePaths") ?? 0) < 0) made = once(["reusePaths"]);
  return {
    output: made.output,
    steps: [...made.saved].flatMap(([id, bytes]) => (bytes === 0 ? [] : [{ id, saved: bytes }])),
    left: [...traits.left].filter(([id]) => settings.plugins[id]),
    moving: traits.moving,
    taken: made.taken,
    takers: made.takers,
    finer: traits.finer,
  };
}
