import { gzipSync } from "fflate";
import type { Config, PluginConfig } from "svgo/browser";
import { type Dimensions, parseSvg, parseViewBox, readDimensions } from "./parse";
import { PLUGINS, type Settings } from "./plugins";
import { EMPTY_REPORT, type SanitizeReport, sanitizeSvg } from "./sanitize";

export type Sizes = { raw: number; gzip: number };

const encoder = new TextEncoder();

export function measure(text: string): Sizes {
  const bytes = encoder.encode(text);
  // Level 9 mirrors what a build pipeline or CDN does with static files; very large inputs use a faster level.
  return { raw: bytes.length, gzip: gzipSync(bytes, { level: bytes.length > 2_000_000 ? 6 : 9 }).length };
}

export type Outcome =
  | {
      status: "ok";
      source: string;
      settings: Settings;
      output: string;
      removed: SanitizeReport;
      before: Sizes;
      after: Sizes;
      dimensions: Dimensions;
    }
  | {
      status: "error";
      source: string;
      settings: Settings;
      /** Where the problem is: in the markup itself, or raised by the optimiser. */
      stage: "parse" | "optimize";
      message: string;
      line?: number;
      column?: number;
      before: Sizes;
    };

let svgo: Promise<typeof import("svgo/browser")> | null = null;

/** SVGO is large, so it is fetched the first time something needs optimising. */
export function loadSvgo() {
  svgo ??= import("svgo/browser");
  return svgo;
}

const COORDINATE_PLUGINS = new Set(["convertPathData", "convertTransform", "cleanupListOfValues", "convertShapeToPath", "mergePaths"]);

type SvgoNode = { name: string; attributes: Record<string, string> };
// SVGO's removeUnknownsAndDefaults deletes the SVG 2 href of <a> and <animate>, and with it the link or the
// shape that should move. Hide it for that one plugin.
const LINKS_BY_HREF = new Set(["a", "animate", "animateTransform", "animateMotion", "animateColor", "set", "mpath"]);
const STASH_LINK_HREF = {
  name: "stashLinkHref",
  fn: () => ({
    element: {
      enter: (node: SvgoNode) => {
        if (LINKS_BY_HREF.has(node.name) && node.attributes.href != null) {
          node.attributes["data-svgsmith-href"] = node.attributes.href;
          delete node.attributes.href;
        }
      },
    },
  }),
} as unknown as PluginConfig;
const RESTORE_LINK_HREF = {
  name: "restoreLinkHref",
  fn: () => ({
    element: {
      enter: (node: SvgoNode) => {
        const href = node.attributes["data-svgsmith-href"];
        if (href != null) {
          delete node.attributes["data-svgsmith-href"];
          node.attributes.href = href;
        }
      },
    },
  }),
} as unknown as PluginConfig;

/** These delete what looks unused, and would empty a file that only keeps symbols for other pages. */
const NOT_FOR_LIBRARIES = ["cleanupIds", "removeUselessDefs", "removeHiddenElems", "removeEmptyContainers", "removeOffCanvasPaths", "reusePaths", "removeDimensions"];
/** These throw away what fades in later, join shapes that move on their own, or turn a bar into a path without a height to grow. */
const NOT_FOR_ANIMATIONS = ["convertShapeToPath", "convertEllipseToCircle", "mergePaths", "collapseGroups", "moveElemsAttrsToGroup", "moveGroupAttrsToElems", "removeHiddenElems", "removeUselessStrokeAndFill", "removeOffCanvasPaths", "convertStyleToAttrs", "convertOneStopGradients", "reusePaths"];
const DRAWS = "path,rect,circle,ellipse,line,polyline,polygon,text,image,use,foreignObject";
const STORES = 'defs,symbol,clipPath,mask,marker,pattern,linearGradient,radialGradient,filter,[display="none"],[style*="display:none"],[style*="display: none"]';

/** Steps that would do harm to this very file, and how many more decimals it needs because it is tiny. */
function careFor(root: Element): { left: Set<string>; finer: number } {
  const left = new Set<string>();
  const empty = ["width", "height"].some((name) => /^\s*0+(?:px)?\s*$/.test(root.getAttribute(name) ?? ""));
  if (empty || !Array.from(root.querySelectorAll(DRAWS)).some((shape) => !shape.closest(STORES))) for (const id of NOT_FOR_LIBRARIES) left.add(id);
  // What is only drawn by a reference has a picture area of its own, so nobody can say what lies outside.
  if (root.querySelector("symbol,marker,pattern,clipPath,mask,svg")) left.add("removeOffCanvasPaths");
  const moving = root.querySelector("animate,animateTransform,animateMotion,animateColor,set") || Array.from(root.querySelectorAll("style")).some((sheet) => /@[\w-]*keyframes\b/i.test(sheet.textContent ?? ""));
  if (moving) for (const id of NOT_FOR_ANIMATIONS) left.add(id);
  const box = parseViewBox(root.getAttribute("viewBox"));
  const size = Math.max(box?.width ?? 0, box?.height ?? 0) || 100;
  return { left, finer: Math.min(6, Math.max(0, Math.ceil(Math.log10(7 / size) - 1e-9))) };
}

/** `keepIds` are ids that aria-labelledby or aria-describedby point at: they must survive the id clean-up. */
export function buildConfig(settings: Settings, keepIds: string[] = [], care: { left: Set<string>; finer: number } = { left: new Set(), finer: 0 }): Config {
  const plugins: PluginConfig[] = [];
  const precision = settings.precision + care.finer;
  for (const plugin of PLUGINS) {
    if (!settings.plugins[plugin.id] || care.left.has(plugin.id)) continue;
    // The precision is for coordinates. Given to every plugin at once it also rounded opacity, stroke width
    // and gradient offsets: at 0 a group with opacity .4 was deleted as invisible.
    if (COORDINATE_PLUGINS.has(plugin.id)) plugins.push({ name: plugin.id, params: { floatPrecision: precision } } as PluginConfig);
    else if (plugin.id === "cleanupNumericValues") plugins.push({ name: plugin.id, params: { floatPrecision: Math.max(precision, 3) } } as PluginConfig);
    else if (plugin.id === "removeUnknownsAndDefaults") plugins.push(STASH_LINK_HREF, { name: plugin.id, params: { keepRoleAttr: true } } as PluginConfig, RESTORE_LINK_HREF);
    else if (plugin.id === "cleanupIds") plugins.push({ name: plugin.id, params: { preserve: keepIds } } as PluginConfig);
    else plugins.push({ name: plugin.id } as PluginConfig);
  }
  return {
    multipass: settings.multipass,
    plugins,
    js2svg: settings.pretty ? { pretty: true, indent: 2 } : { pretty: false },
  };
}

/** Runs one SVG through the whole pipeline: validate, strip unsafe content, optimise, measure. */
export async function processSvg(source: string, settings: Settings): Promise<Outcome> {
  const before = measure(source);
  const parsed = parseSvg(source);
  if (!parsed.ok) {
    return { status: "error", stage: "parse", source, settings, message: parsed.message, line: parsed.line, column: parsed.column, before };
  }
  const dimensions = readDimensions(parsed.root);
  try {
    const cleaned = settings.sanitize ? sanitizeSvg(source) : { svg: source, report: EMPTY_REPORT };
    const { optimize } = await loadSvgo();
    const keepIds = Array.from(parsed.doc.querySelectorAll("[aria-labelledby],[aria-describedby]")).flatMap((el) =>
      `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.split(/\s+/).filter(Boolean),
    );
    const config = buildConfig(settings, keepIds, careFor(parsed.root));
    // inlineStyles moves a rule into style="…", where it outranks the @media and :hover rules it leaves behind.
    const conditionalCss = Array.from(parsed.doc.getElementsByTagName("style")).some((el) => /@media\b|:(?:hover|focus|active|target)\b/i.test(el.textContent ?? ""));
    if (conditionalCss) config.plugins = config.plugins?.filter((plugin) => typeof plugin === "string" || plugin.name !== "inlineStyles");
    const output = optimize(cleaned.svg, config).data;
    return { status: "ok", source, settings, output, removed: cleaned.report, before, after: measure(output), dimensions };
  } catch (error) {
    const reason = (error as { reason?: unknown }).reason;
    const message = typeof reason === "string" ? reason : error instanceof Error ? error.message : "The optimiser could not process this file.";
    return { status: "error", stage: "optimize", source, settings, message, before };
  }
}
