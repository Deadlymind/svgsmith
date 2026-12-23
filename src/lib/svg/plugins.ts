export type PluginGroup = "document" | "safe" | "aggressive";

export type PluginInfo = {
  id: string;
  label: string;
  hint: string;
  group: PluginGroup;
  /** Whether SVGO's own default preset switches it on. */
  default: boolean;
};

/**
 * Every SVGO plugin SVGSmith exposes, in the order SVGO runs them.
 *
 * - "document" plugins decide what is kept in the file (viewBox, IDs, titles, comments).
 * - "safe" plugins tidy the markup without redrawing anything.
 * - "aggressive" plugins rewrite geometry or structure. They give the biggest savings and are
 *   the ones that can change how a file renders or break CSS and scripts that target it.
 */
export const PLUGINS: PluginInfo[] = [
  { id: "removeDoctype", label: "Remove DOCTYPE", hint: "Drops the <!DOCTYPE> declaration.", group: "safe", default: true },
  { id: "removeXMLProcInst", label: "Remove XML declaration", hint: 'Drops the <?xml version="1.0"?> line.', group: "safe", default: true },
  { id: "removeComments", label: "Remove comments", hint: "Deletes <!-- comments -->. Comments starting with <!--! are kept as licence notices.", group: "document", default: true },
  { id: "removeDeprecatedAttrs", label: "Remove deprecated attributes", hint: "Drops attributes that the SVG specification has retired.", group: "safe", default: true },
  { id: "removeMetadata", label: "Remove <metadata>", hint: "Deletes editor metadata blocks such as RDF and Dublin Core.", group: "document", default: true },
  { id: "removeEditorsNSData", label: "Remove editor data", hint: "Strips Inkscape, Sodipodi, Illustrator and Sketch namespaces and their attributes.", group: "safe", default: true },
  { id: "cleanupAttrs", label: "Clean up attribute whitespace", hint: "Removes line breaks and repeated spaces inside attribute values.", group: "safe", default: true },
  { id: "mergeStyles", label: "Merge <style> elements", hint: "Combines several style elements into one.", group: "safe", default: true },
  { id: "inlineStyles", label: "Inline styles", hint: "Moves rules from <style> onto the elements they match. Can break class-based theming.", group: "aggressive", default: true },
  { id: "minifyStyles", label: "Minify styles", hint: "Compresses the CSS in <style> elements and style attributes.", group: "safe", default: true },
  { id: "convertStyleToAttrs", label: "Style to attributes", hint: 'Turns style="fill:red" into fill="red". Changes specificity when CSS also targets the element.', group: "aggressive", default: false },
  { id: "cleanupIds", label: "Minify and remove unused IDs", hint: "Shortens IDs that are referenced and removes the rest. Turn off if CSS, scripts or <use> from outside target your IDs.", group: "document", default: true },
  { id: "removeRasterImages", label: "Remove bitmap images", hint: "Deletes embedded <image> bitmaps.", group: "aggressive", default: false },
  { id: "removeUselessDefs", label: "Remove unused <defs>", hint: "Deletes definitions that have no ID and so cannot be referenced.", group: "safe", default: true },
  { id: "cleanupNumericValues", label: "Round numbers", hint: "Rounds numeric values to the chosen precision and drops default px units.", group: "safe", default: true },
  { id: "cleanupListOfValues", label: "Round lists of numbers", hint: "Rounds values in points, viewBox and similar lists.", group: "aggressive", default: false },
  { id: "convertColors", label: "Shorten colours", hint: "Rewrites colours in their shortest form: rgb(255,0,0) and red both become #f00.", group: "safe", default: true },
  { id: "removeUnknownsAndDefaults", label: "Remove unknowns and defaults", hint: "Drops unknown elements and attributes, and attributes set to their default value.", group: "safe", default: true },
  { id: "removeNonInheritableGroupAttrs", label: "Remove useless group attributes", hint: "Removes presentation attributes from groups that cannot pass them on.", group: "safe", default: true },
  { id: "removeUselessStrokeAndFill", label: "Remove useless stroke and fill", hint: "Drops stroke and fill attributes that have no visible effect.", group: "aggressive", default: true },
  { id: "removeViewBox", label: "Remove viewBox", hint: "Removes the viewBox when it matches width and height. The image then stops scaling with CSS, so leave this off for the web.", group: "document", default: false },
  { id: "cleanupEnableBackground", label: "Clean up enable-background", hint: "Removes or shortens the obsolete enable-background attribute.", group: "safe", default: true },
  { id: "removeHiddenElems", label: "Remove hidden elements", hint: "Deletes elements that are invisible: zero size, display none, empty paths.", group: "aggressive", default: true },
  { id: "removeEmptyText", label: "Remove empty text", hint: "Deletes empty <text>, <tspan> and <tref> elements.", group: "safe", default: true },
  { id: "convertShapeToPath", label: "Shapes to paths", hint: "Converts rect, line, polyline and polygon into shorter <path> elements.", group: "aggressive", default: true },
  { id: "convertEllipseToCircle", label: "Ellipses to circles", hint: "Uses <circle> for ellipses whose radii are equal.", group: "safe", default: true },
  { id: "moveElemsAttrsToGroup", label: "Move attributes to group", hint: "Lifts attributes shared by every child onto the enclosing group.", group: "aggressive", default: true },
  { id: "moveGroupAttrsToElems", label: "Move group attributes to elements", hint: "Pushes some group attributes down so the group can be removed.", group: "aggressive", default: true },
  { id: "collapseGroups", label: "Collapse groups", hint: "Removes <g> wrappers that do nothing.", group: "aggressive", default: true },
  { id: "convertPathData", label: "Optimise path data", hint: "Rewrites path commands in their shortest form at the chosen precision. The biggest saver, and the one most sensitive to low precision.", group: "aggressive", default: true },
  { id: "convertTransform", label: "Simplify transforms", hint: "Merges and shortens transform lists.", group: "aggressive", default: true },
  { id: "convertOneStopGradients", label: "One-stop gradients to colours", hint: "Replaces gradients that have a single stop with a flat colour.", group: "aggressive", default: false },
  { id: "removeEmptyAttrs", label: "Remove empty attributes", hint: "Drops attributes with an empty value.", group: "safe", default: true },
  { id: "removeEmptyContainers", label: "Remove empty containers", hint: "Deletes groups, defs and other containers with nothing inside.", group: "safe", default: true },
  { id: "mergePaths", label: "Merge paths", hint: "Joins neighbouring paths that share the same styling into one.", group: "aggressive", default: true },
  { id: "removeUnusedNS", label: "Remove unused namespaces", hint: "Drops xmlns declarations nothing uses.", group: "safe", default: true },
  { id: "reusePaths", label: "Reuse identical paths", hint: "Replaces repeated paths with <use> references. Helps files with many copies of one shape.", group: "aggressive", default: false },
  { id: "removeOffCanvasPaths", label: "Remove off-canvas paths", hint: "Deletes paths drawn entirely outside the viewBox.", group: "aggressive", default: false },
  { id: "removeTitle", label: "Remove <title>", hint: "Deletes the title. Keep it when the image needs an accessible name or a tooltip.", group: "document", default: false },
  { id: "removeDesc", label: "Remove <desc>", hint: "Deletes editor-generated descriptions. A description you wrote yourself is kept.", group: "document", default: true },
  { id: "removeDimensions", label: "Remove width and height", hint: "Drops width and height and keeps a viewBox, so the image fills its container.", group: "document", default: false },
  { id: "removeStyleElement", label: "Remove <style> elements", hint: "Deletes every style element. Anything styled only by CSS loses its look.", group: "aggressive", default: false },
  { id: "removeXlink", label: "Replace xlink:href", hint: "Uses the modern href attribute. Very old renderers only understand xlink:href.", group: "aggressive", default: false },
  { id: "removeXMLNS", label: "Remove xmlns", hint: "For SVG pasted inline into HTML only. A standalone .svg file will not open without it.", group: "aggressive", default: false },
  { id: "sortAttrs", label: "Sort attributes", hint: "Orders attributes consistently, which helps gzip.", group: "safe", default: true },
  { id: "sortDefsChildren", label: "Sort <defs> children", hint: "Groups similar definitions together, which helps gzip.", group: "safe", default: true },
];

export const PLUGIN_BY_ID = new Map(PLUGINS.map((p) => [p.id, p]));

export type Settings = {
  /** Strip scripts, event handlers and external references before optimising. */
  sanitize: boolean;
  /** Decimal places kept in coordinates. */
  precision: number;
  /** Run the plugins repeatedly until the file stops shrinking. */
  multipass: boolean;
  /** Indent the output instead of writing it on one line. */
  pretty: boolean;
  plugins: Record<string, boolean>;
};

function pluginMap(pick: (plugin: PluginInfo) => boolean): Record<string, boolean> {
  return Object.fromEntries(PLUGINS.map((p) => [p.id, pick(p)]));
}

export type PresetId = "safe" | "default" | "aggressive";

export const PRESETS: { id: PresetId; label: string; hint: string; settings: Settings }[] = [
  {
    id: "safe",
    label: "Safe",
    hint: "Only clean-up that cannot change the picture. IDs, titles and structure stay as they are.",
    settings: {
      sanitize: true,
      precision: 4,
      multipass: false,
      pretty: false,
      plugins: {
        ...pluginMap((p) => p.group === "safe" && p.default),
        removeComments: true,
        removeMetadata: true,
      },
    },
  },
  {
    id: "default",
    label: "Balanced",
    hint: "SVGO's default set. Right for almost every file.",
    settings: {
      sanitize: true,
      precision: 3,
      multipass: true,
      pretty: false,
      plugins: pluginMap((p) => p.default),
    },
  },
  {
    id: "aggressive",
    label: "Aggressive",
    hint: "Lower precision can shrink files further. Compare the images before exporting.",
    settings: {
      sanitize: true,
      precision: 2,
      multipass: true,
      pretty: false,
      plugins: {
        ...pluginMap((p) => p.default),
        convertStyleToAttrs: true,
        cleanupListOfValues: true,
        convertOneStopGradients: true,
        reusePaths: true,
        removeOffCanvasPaths: true,
        removeTitle: true,
        removeDimensions: true,
      },
    },
  },
];

export const DEFAULT_SETTINGS: Settings = PRESETS[1].settings;

export function matchingPreset(settings: Settings): PresetId | null {
  for (const preset of PRESETS) {
    const s = preset.settings;
    if (s.precision !== settings.precision || s.multipass !== settings.multipass) continue;
    if (PLUGINS.every((p) => Boolean(s.plugins[p.id]) === Boolean(settings.plugins[p.id]))) return preset.id;
  }
  return null;
}

const STORAGE_KEY = "svgsmith:settings:v2";
/** The classic design keeps its settings under this name. They belong to it: this design only reads them. */
const CLASSIC_KEY = "svgsmith:settings:v1";

/** Settings from outside of this version of the app: only what it knows counts, always in the same order. */
export function readSettings(saved: Partial<Settings> | null | undefined): Settings {
  const precision = Number(saved?.precision ?? Number.NaN);
  const flag = (name: "sanitize" | "multipass" | "pretty") => (typeof saved?.[name] === "boolean" ? saved[name] : DEFAULT_SETTINGS[name]);
  return {
    sanitize: flag("sanitize"),
    precision: Number.isInteger(precision) && precision >= 0 && precision <= 8 ? precision : DEFAULT_SETTINGS.precision,
    multipass: flag("multipass"),
    pretty: flag("pretty"),
    plugins: Object.fromEntries(
      PLUGINS.map((p) => {
        const value = saved?.plugins?.[p.id];
        return [p.id, typeof value === "boolean" ? value : p.default];
      }),
    ),
  };
}

function stored(key: string): Settings | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null") as Partial<Settings> | null;
    return saved && readSettings(saved);
  } catch {
    return null;
  }
}

export const loadSettings = (): Settings => stored(STORAGE_KEY) ?? DEFAULT_SETTINGS;
export const classicSettings = (): Settings | null => stored(CLASSIC_KEY);

export function saveSettings(settings: Settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode or a full disk: the settings simply are not remembered.
  }
}
