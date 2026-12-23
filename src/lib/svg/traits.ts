/**
 * What has to be known about a file before SVGO may touch it. SVGO looks at a drawing as it stands still, all by
 * itself and with a small part of CSS. Whatever a browser reads beyond that is recognised here, and the steps that
 * would do harm are left out for this one file.
 */
import { type Block, plainCss, readBlocks } from "./css";
import { attribute, decodeEntities, inherited, inside, localName, type Markup, property, readMarkup, type Tag } from "./markup";
import { type Matrix, parseTransform } from "./matrix";

/**
 * - "moving": it is animated, and the step looks at the first moment only.
 * - "rules": its style sheet counts, names or measures elements that the step would change.
 * - "library": it keeps symbols for other pages, and the step deletes what looks unused.
 * - "parts": another part of the drawing relies on what the step would change.
 */
export type Reason = "moving" | "rules" | "library" | "parts";

export type Traits = {
  /** Steps that would do harm to this very file. */
  left: ReadonlyMap<string, Reason>;
  /** The pages that show these drawings are not known, and neither is what they tell them. */
  library: boolean;
  /** Ids that something points at which SVGO does not read. */
  keepIds: string[];
  /** Private namespaces of drawing programs that SVGO has never heard of. */
  editors: string[];
  moving: boolean;
  /** Shapes turn around a point of their own, so a transformation cannot be worked into their outline. */
  turning: boolean;
  /** Arrow heads, or strokes that only a rule of the style sheet gives: also a point that draws nothing counts. */
  everyPoint: boolean;
  /** The style sheet uses CSS that SVGO's own reader would drop. */
  modern: boolean;
  /** Invisible shapes can be there to be clicked or pointed at. */
  touchable: boolean;
  /** Decimals that are needed on top of the chosen ones, because the drawing is tiny or enlarged later. */
  finer: number;
  /** Decimals for the factors of a transformation. */
  factors: number;
};

const NO_TRAITS: Traits = { left: new Map(), library: false, keepIds: [], editors: [], moving: false, turning: false, everyPoint: false, modern: false, touchable: false, finer: 0, factors: 5 };

const ANIMATIONS = new Set(["animate", "animateTransform", "animateMotion", "animateColor", "set"]);
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const DRAWS = new Set([...SHAPES, "text", "image", "use", "foreignObject"]);
/** What stands in here is only drawn where something points at it. */
const STORES = new Set(["defs", "symbol", "clipPath", "mask", "marker", "pattern", "linearGradient", "radialGradient", "filter"]);
/** Namespaces that mean something to a browser, or belong to the <metadata> that has a switch of its own. */
const SHARED = /w3\.org|purl\.org|creativecommons\.org|web\.resource\.org/;

/** These throw away what fades in later, join shapes that move on their own, or turn a bar into a path without a height to grow. */
const STILL_ONLY = ["convertShapeToPath", "convertEllipseToCircle", "mergePaths", "collapseGroups", "moveElemsAttrsToGroup", "moveGroupAttrsToElems", "removeHiddenElems", "removeUselessStrokeAndFill", "removeOffCanvasPaths", "convertStyleToAttrs", "convertOneStopGradients", "reusePaths"];
/** These add, remove, join or reorder elements. */
const COUNTS = ["removeMetadata", "removeEditorsNSData", "mergeStyles", "inlineStyles", "removeRasterImages", "removeUselessDefs", "removeUnknownsAndDefaults", "removeHiddenElems", "removeEmptyText", "convertShapeToPath", "convertEllipseToCircle", "collapseGroups", "removeEmptyContainers", "mergePaths", "reusePaths", "removeOffCanvasPaths", "removeTitle", "removeDesc", "sortDefsChildren"];
/** These rewrite attributes or carry them to another element. */
const REWRITES = ["removeDeprecatedAttrs", "cleanupAttrs", "inlineStyles", "convertStyleToAttrs", "cleanupIds", "cleanupNumericValues", "cleanupListOfValues", "convertColors", "removeUnknownsAndDefaults", "removeNonInheritableGroupAttrs", "removeUselessStrokeAndFill", "convertShapeToPath", "convertEllipseToCircle", "moveElemsAttrsToGroup", "moveGroupAttrsToElems", "collapseGroups", "convertPathData", "convertTransform", "removeEmptyAttrs", "mergePaths", "reusePaths"];
const REGROUPS = ["moveElemsAttrsToGroup", "moveGroupAttrsToElems", "collapseGroups"];

// ---------------------------------------------------------------------------------------------
// The style sheet

const COUNTING = /:(?:nth-|first-|last-|only-|empty\b|has\()|[+~]/;
const NAMING = /(?:^|[\s,>+~(])(?:rect|line|polyline|polygon|circle|ellipse|path|use)(?=$|[\s.,#:[>+~)])/;
const GROUPS = /(?:^|[\s,>+~(])g(?=$|[\s.,#:[>+~)])/;
const WAITING = /:(?!nth-|first-|last-|only-|empty|root|not|is|where|has)[a-z]/i;
const MODERN = /\\|:(?:is|where|has)\(/;
const GEOMETRY = /(?:^|[;{\s])(?:x|y|width|height|cx|cy|r|rx|ry|d)\s*:/i;
const TURNING = /(?:^|[;{\s"])(?:transform(?:-origin|-box)?|rotate|scale|translate|offset(?:-\w+)?)\s*:/i;
const isAt = (block: Block | null): boolean => Boolean(block?.head.startsWith("@"));

function readSheet(css: string) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, " ");
  const blocks = readBlocks(plain);
  const within = (block: Block, test: (outer: Block) => boolean): boolean => Boolean(block.outer && (test(block.outer) || within(block.outer, test)));
  const frames = (block: Block) => within(block, ({ head }) => /^@[\w-]*keyframes/i.test(head));
  const rules = blocks.filter((block) => !isAt(block) && !frames(block));
  const nested = rules.some((block) => within(block, (outer) => !isAt(outer)));
  // What stands in square brackets has a test of its own.
  const selectors = rules.map(({ head }) => head.replace(/\[[^\]]*\]/g, "[]"));
  const single = selectors.flatMap((head) => head.replace(/\([^()]*\)/g, "").split(",")).map((one) => one.trim().replace(/^(?:svg|:root)\s+(?=[\w.#*[:])/, ""));
  const conditions = blocks.filter((block) => isAt(block) && !/^@(?:font-face|[\w-]*keyframes|property)/i.test(block.head)).map(({ head }) => head);
  const some = (test: RegExp) => selectors.some((head) => test.test(head));
  const attributes = rules.flatMap(({ head }) => [...head.matchAll(/\[\s*([\w:-]+)/g)].map(([, name]) => name));
  return {
    counting: some(COUNTING),
    nesting: nested || single.some((one) => /[^\s>]\s*[\s>]\s*[^\s>]/.test(one)),
    naming: some(NAMING),
    groups: some(GROUPS),
    waiting: some(WAITING) || conditions.length > 0,
    modern: nested || some(MODERN) || conditions.some((head) => !/^@media\b/i.test(head) || /[<>]/.test(head)) || /@(?:layer|property|namespace)\b/i.test(plain),
    reading: attributes.some((name) => !/^(?:data-|class$)/.test(name)),
    measuring: rules.some(({ head, body }) => !/^(?:svg|:root)$/.test(head) && GEOMETRY.test(body)),
    turning: rules.some(({ body }) => TURNING.test(body)),
    stroking: /(?:^|[;{\s])stroke\s*:/i.test(plain),
    keyframes: /@[\w-]*keyframes\b/i.test(plain),
    morphing: /[;{\s]d\s*:\s*path\(/i.test(plain),
  };
}

// ---------------------------------------------------------------------------------------------
// Sizes

const numbers = (text: string | null) => (text?.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? []).map(Number);
/** The factors by which a transformation stretches along the two axes. */
const stretch = (m: Matrix) => [Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3])];

/** Rounding is harmless in a drawing that is at least seven units wide. A smaller one needs more digits for the same picture. */
function findSizes(markup: Markup): { finer: number; factors: number } {
  const byId = new Map(markup.tags.flatMap((tag) => (attribute(tag, "id") ? [[attribute(tag, "id") as string, tag] as const] : [])));
  const seen = new Map<Tag, number>();
  let [largest, smallest] = [0, 1];
  const rootBox = numbers(attribute(markup.root, "viewBox"));
  const rootSize = Math.max(rootBox[2] || 0, rootBox[3] || 0) || Math.max(...["width", "height"].map((name) => numbers(attribute(markup.root, name))[0] || 0)) || 100;

  const look = (tag: Tag, before: number, depth: number) => {
    const name = localName(tag);
    let unit = before;
    const box = numbers(attribute(tag, "viewBox"));
    if (box.length === 4 && box[2] > 0 && box[3] > 0) unit = 1 / Math.max(box[2], box[3]);
    for (const units of ["clipPathUnits", "maskContentUnits", "patternContentUnits"]) if (attribute(tag, units)?.trim() === "objectBoundingBox") unit = 1;
    for (const which of ["transform", "gradientTransform", "patternTransform"]) {
      const matrix = parseTransform(which === "transform" ? property(tag, which) : attribute(tag, which));
      if (!matrix) continue;
      const factors = stretch(matrix);
      if (which === "transform") unit *= Math.max(...factors);
      for (const factor of factors) if (factor > 0) smallest = Math.min(smallest, factor);
    }
    // A shape that is used in several places counts where it is largest.
    if (!(unit > (seen.get(tag) ?? 0)) || !Number.isFinite(unit)) return;
    seen.set(tag, unit);
    if (SHAPES.has(name)) largest = Math.max(largest, unit);
    if (name === "use" && depth < 8) {
      const target = byId.get((attribute(tag, "href") ?? attribute(tag, "xlink:href") ?? "").replace(/^#/, ""));
      if (target) look(target, unit, depth + 1);
    }
    for (const child of tag.children) look(child, unit, depth);
  };
  look(markup.root, 1 / rootSize, 0);
  const digits = (value: number) => Math.max(0, Math.ceil(Math.log10(value) - 1e-9));
  return { finer: Math.min(6, digits(largest * 7)), factors: 5 + Math.min(10, digits(1 / smallest)) };
}

// ---------------------------------------------------------------------------------------------
// All of it together

const REFERENCE = /url\(\s*["']?\s*#([^"')\s]+)/g;

export function traitsOf(source: string): Traits {
  const markup = readMarkup(source);
  if (!markup) return NO_TRAITS;
  const { tags, root } = markup;
  const css = tags.flatMap((tag) => (localName(tag) === "style" ? [plainCss(inside(source, tag), decodeEntities)] : [])).join("\n");
  const sheet = readSheet(css);
  const shapes = tags.filter((tag) => SHAPES.has(localName(tag)));
  const animations = tags.filter((tag) => ANIMATIONS.has(localName(tag)));
  const uses = (name: string) => tags.some((tag) => property(tag, name) !== null);

  const left = new Map<string, Reason>();
  const leave = (reason: Reason, when: boolean, ids: readonly string[]) => {
    if (when) for (const id of ids) if (!left.has(id)) left.set(id, reason);
  };

  const moving = animations.length > 0 || sheet.keyframes;
  leave("moving", moving, STILL_ONLY);
  leave("moving", animations.some((tag) => attribute(tag, "attributeName")?.trim() === "d") || sheet.morphing, ["convertPathData"]);

  leave("rules", sheet.counting, COUNTS);
  leave("rules", sheet.nesting, ["collapseGroups", "reusePaths"]);
  leave("rules", sheet.naming, ["convertShapeToPath", "convertEllipseToCircle", "reusePaths"]);
  leave("rules", sheet.groups, ["collapseGroups"]);
  leave("rules", sheet.waiting || sheet.modern, ["inlineStyles", "convertStyleToAttrs"]);
  leave("rules", sheet.reading, REWRITES);
  // SVGO judges by the rules it can read. With others about, it cannot know what is hidden or has no stroke.
  leave("rules", sheet.modern, ["removeHiddenElems", "removeUselessStrokeAndFill", "mergePaths", "moveElemsAttrsToGroup"]);
  leave("rules", sheet.measuring || shapes.some((tag) => GEOMETRY.test(attribute(tag, "style") ?? "")), ["convertShapeToPath", "convertEllipseToCircle", "removeHiddenElems", "reusePaths"]);

  // A file that draws nothing by itself is a sprite sheet.
  const asleep = (tag: Tag): boolean => STORES.has(localName(tag)) || property(tag, "display") === "none";
  const awake = (tag: Tag | null): boolean => !tag || (!asleep(tag) && awake(tag.parent));
  const empty = ["width", "height"].some((name) => /^\s*0+(?:\.0*)?(?:px|em|rem|%)?\s*$/.test(property(root, name) ?? ""));
  const library = empty || !tags.some((tag) => DRAWS.has(localName(tag)) && awake(tag));
  leave("library", library, ["cleanupIds", "removeUselessDefs", "removeHiddenElems", "removeEmptyContainers", "reusePaths", "removeDimensions"]);

  const referenced = new Set(tags.flatMap((tag) => tag.attributes.flatMap(({ name, value }) => (/(?:^|:)href$/.test(name) && value.trim().startsWith("#") ? [value.trim().slice(1)] : [...value.matchAll(REFERENCE)].map(([, id]) => id)))));
  const unseen = (tag: Tag | null): boolean => Boolean(tag && (property(tag, "display") === "none" || Number(property(tag, "opacity") ?? 1) === 0 || unseen(tag.parent)));
  const veiled = (tag: Tag) => /hidden|collapse/.test(inherited(tag, "visibility") ?? "");
  const shownAgain = (tag: Tag) => property(tag, "visibility") === "visible" && tag.parent !== null && veiled(tag.parent);
  leave("parts", tags.some((tag) => (referenced.has(attribute(tag, "id") ?? "") && (unseen(tag) || veiled(tag))) || shownAgain(tag)), ["removeHiddenElems"]);

  const turning = sheet.turning || uses("transform-origin") || uses("transform-box") || tags.some((tag) => TURNING.test(attribute(tag, "style") ?? ""));
  leave("parts", turning, [...REGROUPS, "mergePaths"]);
  leave("parts", uses("pathLength"), ["mergePaths"]);
  const seeThrough = (tag: Tag) => {
    const stops = tag.children.filter((child) => localName(child) === "stop");
    return /Gradient$/.test(localName(tag)) && stops.length === 1 && Number(property(stops[0], "stop-opacity") ?? 1) !== 1;
  };
  leave("parts", tags.some(seeThrough), ["convertOneStopGradients"]);

  const markers = ["marker", "marker-start", "marker-mid", "marker-end"].some(uses) || /marker(?:-start|-mid|-end)?\s*:/i.test(css);
  leave("parts", markers, ["mergePaths"]);

  const words = (tag: Tag, name: string) => attribute(tag, name)?.split(/\s+/).filter(Boolean) ?? [];
  const ids = new Set(tags.flatMap((tag) => attribute(tag, "id") ?? []));
  const keepIds = tags.flatMap((tag) => [
    ...["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "aria-details", "aria-flowto", "aria-activedescendant", "for", "form", "list", "headers"].flatMap((name) => words(tag, name)),
    // "id.click+1s; other.end": SVGO reads the first one only, and only a name without a hyphen.
    ...["begin", "end"].flatMap((name) => (attribute(tag, name) ?? "").split(";").flatMap((one) => {
      const parts = one.trim().replace(/\\/g, "").split(".");
      return parts.map((_, index) => parts.slice(0, index).join(".")).filter((id) => ids.has(id));
    })),
    ...(localName(tag) === "view" ? words(tag, "id") : []),
  ]);

  return {
    left,
    library,
    keepIds,
    editors: root.attributes.flatMap(({ name, value }) => (name.startsWith("xmlns:") && value && !SHARED.test(value) ? [value] : [])),
    moving,
    turning: turning || moving,
    everyPoint: markers || (sheet.modern && sheet.stroking),
    modern: sheet.modern,
    touchable: tags.some((tag) => (localName(tag) === "a" && tag.parent !== null) || (localName(tag) === "title" && tag.parent !== root)) || uses("pointer-events") || uses("cursor") || sheet.waiting,
    ...findSizes(markup),
  };
}
