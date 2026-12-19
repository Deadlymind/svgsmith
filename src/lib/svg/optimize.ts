import { gzipSync } from "fflate";
import type { Config, PluginConfig } from "svgo/browser";
import { type Dimensions, parseSvg, readDimensions } from "./parse";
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

export function buildConfig(settings: Settings): Config {
  const plugins: PluginConfig[] = [];
  for (const plugin of PLUGINS) {
    if (!settings.plugins[plugin.id]) continue;
    // The precision is for coordinates. Given to every plugin at once it also rounded opacity, stroke width
    // and gradient offsets: at 0 a group with opacity .4 was deleted as invisible.
    if (COORDINATE_PLUGINS.has(plugin.id)) plugins.push({ name: plugin.id, params: { floatPrecision: settings.precision } } as PluginConfig);
    else if (plugin.id === "cleanupNumericValues") plugins.push({ name: plugin.id, params: { floatPrecision: Math.max(settings.precision, 3) } } as PluginConfig);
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
    const output = optimize(cleaned.svg, buildConfig(settings)).data;
    return { status: "ok", source, settings, output, removed: cleaned.report, before, after: measure(output), dimensions };
  } catch (error) {
    const reason = (error as { reason?: unknown }).reason;
    const message = typeof reason === "string" ? reason : error instanceof Error ? error.message : "The optimiser could not process this file.";
    return { status: "error", stage: "optimize", source, settings, message, before };
  }
}
