/** The switched on steps as SVGO wants them, with everything around them that keeps the drawing as it is. */
import type { Config, PluginConfig } from "svgo/browser";
import { readBlocks, squeezeCss } from "./css";
import { IDENTITY, type Matrix, parseTransform } from "./matrix";
import { parseLength, parseViewBox } from "./parse";
import { cubicBox, longhand, turned } from "./path";
import { PLUGINS, type Settings } from "./plugins";
import { findShown, type Shown } from "./shown";
import { rounded, steady } from "./steady";
import type { Traits } from "./traits";
import { custom, eachElement, LOOKS, looksOf, rootOf, said, take, textOf, type XastNode } from "./xast";

// ---------------------------------------------------------------------------------------------
// Attributes that a step must not see

const MARK = "data-svgsmith-";

const show = custom("show", (root) =>
  eachElement(root, ({ attributes }) => {
    for (const name of Object.keys(attributes)) {
      if (!name.startsWith(MARK)) continue;
      attributes[name.slice(MARK.length)] = attributes[name];
      delete attributes[name];
    }
  }),
);

const hide = ({ attributes }: XastNode, name: string) => {
  if (attributes[name] === undefined) return;
  attributes[MARK + name] = attributes[name];
  delete attributes[name];
};

/** Puts attributes under another name while one step works. */
const hidden = (step: PluginConfig, choose: (root: XastNode) => (element: XastNode) => readonly string[]): PluginConfig[] => [
  custom("hide", (root) => {
    const names = choose(root);
    eachElement(root, (element) => {
      for (const name of names(element)) hide(element, name);
    });
  }),
  step,
  show,
];

/** Browsers read these where SVGO takes them for unknown and deletes them. */
const KNOWN = ["href", "pathLength", "rel", "download", "ping", "hreflang", "referrerpolicy", "crossorigin", "decoding", "fetchpriority", "lang", "tabindex", "side", "path", "edgeMode", "white-space", "inline-size", "font-variation-settings", "transform-origin", "transform-box", "mask-type"];

/** A rule that is still in the style sheet wins against an attribute, but not against a style="…". */
function contested(root: XastNode): (element: XastNode) => readonly string[] {
  const ruled = new Set<string>();
  eachElement(root, (element) => {
    if (element.name === "style") for (const [, name] of textOf(element).matchAll(/([\w-]+)\s*:/g)) ruled.add(name.toLowerCase());
  });
  if (!ruled.size) return () => [];
  return ({ attributes }) => ([...(attributes.style ?? "").matchAll(/(?:^|;)\s*([\w-]+)\s*:/g)].some(([, name]) => ruled.has(name.toLowerCase()) || ruled.has(name.toLowerCase().split("-")[0]) || ruled.has("all")) ? ["style"] : []);
}

/** A group hands its style="…" and its class to its only child, where they beat what the child says itself. */
const APART = `${MARK}apart`;
const letGo = custom("let-go", (root) => eachElement(root, ({ attributes }) => delete attributes[APART]));
const heldApart = (step: PluginConfig): PluginConfig[] => [
  custom("hold", (root) => {
    let count = 0;
    eachElement(root, (element) => {
      const [child] = element.children;
      if (element.name !== "g" || element.children.length !== 1 || child.type !== "element") return;
      if (!element.attributes.style && !element.attributes.class) return;
      if (!Object.keys(child.attributes).some((name) => name === "transform" || LOOKS.test(name))) return;
      // SVGO joins two elements only when they agree about such an attribute.
      for (const one of [element, child]) one.attributes[APART] ??= String((count += 1));
    });
  }),
  step,
  letGo,
];

// ---------------------------------------------------------------------------------------------
// Steps of our own

const extraOf = (text: string): number => [...text.matchAll(/[&<>"']/g)].reduce((sum, [char]) => sum + (char === "&" ? 4 : char === '"' || char === "'" ? 5 : 3), 0);

/** LibreOffice writes its style sheet in three parts, and SVGO reads the first one only. References get along without blanks. */
const tidy = custom("tidy", (root) =>
  eachElement(root, (element) => {
    for (const [name, value] of Object.entries(element.attributes)) if (value?.includes("url(")) element.attributes[name] = value.replace(/url\(\s*(["']?)\s*#\s*([^"')]*?)\s*\1\s*\)/g, "url($1#$2$1)");
    if (element.name !== "style" || element.children.length < 2) return;
    const text = textOf(element);
    element.children = [{ ...element.children[0], type: element.children.some(({ type }) => type === "cdata") ? "cdata" : "text", value: text }];
  }),
);

const squeeze = custom("squeeze", (root) =>
  eachElement(root, (element, parent) => {
    if (element.name !== "style" || !element.children.length) return;
    const text = squeezeCss(textOf(element));
    if (text) element.children = [{ ...element.children[0], type: /[<&]/.test(text) ? "cdata" : "text", value: text }];
    else take(element, parent);
  }),
);

/** A style sheet as text or as CDATA, whichever is shorter. */
const wrap = custom("wrap", (root) =>
  eachElement(root, (element) => {
    if (element.name !== "style" || element.children.length !== 1) return;
    const [child] = element.children;
    if (child.type === "text" || child.type === "cdata") child.type = extraOf(child.value) > 12 && !child.value.includes("]]>") ? "cdata" : "text";
  }),
);

/**
 * SVGO's own step also takes the size of drawings within the drawing, which then fill it up, and does not care when
 * the picture is wider than its viewBox: the empty room at the sides would be gone.
 */
const removeDimensions = custom("dimensions", (root) => {
  const attributes = rootOf(root)?.attributes;
  if (!attributes) return;
  const [width, height] = [parseLength(attributes.width ?? null), parseLength(attributes.height ?? null)];
  const box = parseViewBox(attributes.viewBox ?? null);
  if (!box && !(width && height)) return;
  if (!box) attributes.viewBox = `0 0 ${width} ${height}`;
  else if (width && height && Math.abs(width / height / (box.width / box.height) - 1) > 0.002) {
    if (!/^(?:xMidYMid(?: meet)?)?$/.test(attributes.preserveAspectRatio?.trim() ?? "")) return;
    const unit = Math.max(box.width / width, box.height / height);
    const [wide, high] = [width * unit, height * unit];
    attributes.viewBox = [box.x - (wide - box.width) / 2, box.y - (high - box.height) / 2, wide, high].map((value) => Number(value.toPrecision(7))).join(" ");
  }
  delete attributes.width;
  delete attributes.height;
});

const STORED = new Set(["defs", "symbol", "clipPath", "mask", "marker", "pattern", "svg"]);

/** SVGO also calls a slanted line outside, and paths of a symbol that has a picture area of its own. */
const removeOffCanvas = custom("outside", (root) => {
  const svg = rootOf(root);
  const area = parseViewBox(svg?.attributes.viewBox ?? null);
  if (!svg || !area) return;
  const go = (node: XastNode, stroke: number) => {
    for (const child of [...node.children]) {
      if (child.type !== "element" || STORED.has(child.name)) continue;
      const { attributes, name, children } = child;
      // What is moved, filtered or styled elsewhere may well reach into the picture.
      if (["transform", "filter", "style", "class", "id"].some((one) => attributes[one] !== undefined)) continue;
      const wide = attributes["stroke-width"] === undefined ? stroke : Number(attributes["stroke-width"]);
      if (name === "path" && attributes.d && !children.length && !Object.keys(attributes).some((one) => one.startsWith("marker"))) {
        const box = cubicBox(attributes.d);
        const reach = (Number.isFinite(wide) ? wide : 1e9) * 2;
        if (box && (box.right + reach < area.x || box.left - reach > area.x + area.width || box.bottom + reach < area.y || box.top - reach > area.y + area.height)) take(child, node);
      } else go(child, wide);
    }
  };
  const inline = ["style", "class", "filter"].some((one) => svg.attributes[one] !== undefined);
  if (!inline) go(svg, Number(svg.attributes["stroke-width"] ?? 1));
});

/** The step that repeats shapes declares the old prefix for its references, also when it made none. */
const dropPrefix = custom("prefix", (root) => {
  const svg = rootOf(root);
  let used = false;
  eachElement(root, ({ name, attributes }) => {
    if (name.startsWith("xlink:") || Object.keys(attributes).some((one) => one.startsWith("xlink:"))) used = true;
  });
  if (svg && !used) delete svg.attributes["xmlns:xlink"];
});

/** SVGO turns arcs the wrong way round when a transformation mirrors them along a diagonal, as matrix(0 1 1 0 0 0) does. */
const misread = (m: Matrix): boolean => ((m[0] < 0) !== (m[3] < 0)) !== m[0] * m[3] - m[1] * m[2] < 0;

/** The stroke of an outline that a <use> shows: "none", or anything it could still become there. */
const strokeOf = (element: XastNode, { dressed, within }: Shown) => (dressed.has(element) ? within(element, "stroke") ?? "any" : "none");

/** What rounding does to circles and closed outlines is repaired, see steady.ts. */
function steadily(step: PluginConfig, digits: number, library: boolean): PluginConfig[] {
  const before = new Map<XastNode, { attributes: XastNode["attributes"]; d: string }>();
  const lent = new Map<XastNode, string[]>();

  /** Works a transformation that SVGO would get wrong into the outline, or keeps it out of its sight. */
  const turnFirst = (element: XastNode, matrix: Matrix) => {
    const { attributes } = element;
    const tied = Object.entries(attributes).some(([name, value]) => name === "id" || name === "style" || name === "class" || value?.includes("url("));
    const d = tied ? null : turned(attributes.d ?? "", matrix, digits + 2);
    if (!d) return hide(element, "transform");
    delete attributes.transform;
    attributes.d = d;
    delete element.pathJS;
    before.set(element, { attributes: { ...attributes }, d });
  };

  return [
    custom("before", (root) => {
      const shown = findShown(root, library);
      eachElement(root, (element) => {
        const { attributes } = element;
        if (!attributes.d) return;
        before.set(element, { attributes: { ...attributes }, d: attributes.d });
        const stroke = strokeOf(element, shown);
        const matrix = attributes.transform && /a/i.test(attributes.d) ? parseTransform(attributes.transform) : null;
        if (stroke !== "none") hide(element, "transform");
        else if (matrix && misread(matrix)) turnFirst(element, matrix);
        // SVGO makes c…s… to q…c… and takes the point that the second curve mirrors from the new q instead of the old c.
        const long = longhand(attributes.d);
        if (long !== attributes.d) {
          attributes.d = long;
          delete element.pathJS;
        }
        if (stroke === "none") return;
        // A stroke and round ends that only the <use> gives have to be there while SVGO looks for useless points.
        const lend = { ...(stroke === "any" ? { stroke: "#000" } : {}), ...(shown.within(element, "stroke-linecap") ? {} : { "stroke-linecap": "square" }) };
        Object.assign(attributes, lend);
        lent.set(element, Object.keys(lend));
      });
    }),
    step,
    show,
    custom("steady", (root) => {
      eachElement(root, (element) => {
        for (const name of lent.get(element) ?? []) delete element.attributes[name];
        const old = before.get(element);
        const now = element.attributes.d;
        if (!old || now === old.d) return;
        if (now === longhand(old.d)) {
          element.attributes.d = old.d;
          delete element.pathJS;
          return;
        }
        const { transform } = old.attributes;
        const matrix = transform && !element.attributes.transform ? parseTransform(transform) : IDENTITY;
        const d = matrix && now ? steady(old.d, now, digits, matrix) : null;
        if (d && d === now) return;
        if (d) element.attributes.d = d;
        else element.attributes = { ...old.attributes, d: rounded(old.d, digits) };
        // SVGO keeps the path it has read. The next step would write that down again.
        delete element.pathJS;
      });
      before.clear();
      lent.clear();
    }),
  ];
}

const OPACITY = /^(?:1(?:\.0*)?|100%)$/;
const CLEAR = /rgba|hsla|\/|transparent|^#(?:[\da-f]{4}|[\da-f]{8})$/i;

/**
 * SVGO joins shapes that lie next to each other. As one path all of them are filled first and then get their
 * strokes, where before each covered the one below it. That only comes out the same for solid strokes without a
 * fill, or when the shapes keep their distance.
 */
const strokesApart = (step: PluginConfig, library: boolean): PluginConfig[] => [
  custom("strokes", (root) => {
    const { dressed } = findShown(root, library);
    const classes = new Map<string, Map<string, string>>();
    let sheet = "";
    eachElement(root, (element) => {
      if (element.name === "style") sheet += textOf(element);
    });
    for (const { head, body } of readBlocks(sheet)) {
      for (const one of head.split(",")) {
        const [, name = "*"] = /^\s*\.([\w-]+)\s*$/.exec(one) ?? [];
        const all = classes.get(name) ?? new Map<string, string>();
        for (const [, property, value] of body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) all.set(property.toLowerCase(), value.replace(/!important/i, "").trim());
        classes.set(name, all);
      }
    }
    const NAMES = ["stroke", "fill", "stroke-width", "stroke-miterlimit", "stroke-opacity", "paint-order", "opacity"];
    let count = 0;
    const go = (node: XastNode, handed: Record<string, string | undefined>) => {
      // Shapes of one number may be joined.
      let taken: NonNullable<ReturnType<typeof cubicBox>>[] = [];
      for (const child of node.children) {
        if (child.type !== "element") continue;
        const here: Record<string, string | undefined> = { ...handed, opacity: undefined };
        // A rule with another selector than a class may reach anything.
        const rules = ["*", ...(child.attributes.class ?? "").split(/\s+/)].flatMap((name) => classes.get(name) ?? []);
        for (const name of NAMES) {
          const value = [...rules.map((rule) => rule.get(name)), said(child, name)].filter((one) => one !== undefined && one !== "inherit").pop();
          if (value !== undefined) here[name] = value;
        }
        if (child.name === "path") {
          const stroked = (here.stroke ?? "none") !== "none" || (dressed.has(child) && here.stroke === undefined);
          const solid = here.fill === "none" && !CLEAR.test(here.stroke ?? "") && OPACITY.test(here["stroke-opacity"] ?? "1") && OPACITY.test(here.opacity ?? "1") && /^(?:normal|fill.*)$/.test(here["paint-order"] ?? "normal");
          if (stroked && !solid) {
            const reach = (Number(here["stroke-width"] ?? (dressed.has(child) ? "?" : 1)) / 2) * Math.max(2, Number(here["stroke-miterlimit"] ?? 4));
            const box = cubicBox(child.attributes.d ?? "");
            const room = box && reach >= 0 ? { left: box.left - reach, right: box.right + reach, top: box.top - reach, bottom: box.bottom + reach } : null;
            if (!room || taken.some((one) => one.left < room.right && one.right > room.left && one.top < room.bottom && one.bottom > room.top)) {
              count += 1;
              taken = [];
            }
            if (room) taken.push(room);
            child.attributes[APART] = String(count);
          }
        }
        go(child, here);
      }
    };
    go(root, {});
  }),
  step,
  letGo,
];

// ---------------------------------------------------------------------------------------------
// The recipe

/** `around` may put something before and behind each of them. */
export function buildConfig(settings: Settings, traits: Traits, around: (id: string, steps: PluginConfig[]) => PluginConfig[] = (_, steps) => steps): Config {
  const digits = settings.precision + traits.finer;
  const { library } = traits;
  const plugins: PluginConfig[] = [tidy];
  for (const { id } of PLUGINS) {
    if (!settings.plugins[id] || traits.left.has(id)) continue;
    const step = (params?: object) => ({ name: id, params }) as PluginConfig;
    const rounding = { floatPrecision: digits };
    const make: Record<string, () => PluginConfig[]> = {
      // The precision is for coordinates. Given to every plugin at once it also rounded opacity, stroke width
      // and gradient offsets: at 0 a group with opacity .4 was deleted as invisible.
      convertShapeToPath: () => [step(rounding)],
      cleanupListOfValues: () => [step(rounding)],
      // The numbers are rounded already. The radius of a half circle can need a digit more.
      mergePaths: () => strokesApart(step({ floatPrecision: digits + 3 }), library),
      // Without its unit a drawing in millimetres would lose its real size.
      cleanupNumericValues: () => [step({ floatPrecision: Math.max(digits, 3), convertToPx: false })],
      convertPathData: () => steadily(step({ ...rounding, transformPrecision: traits.factors, ...(traits.turning ? { applyTransforms: false } : {}), ...(traits.everyPoint ? { removeUseless: false, collapseRepeated: false, convertToZ: false } : {}) }), digits, library),
      // SVGO derives the digits of an angle from those of the matrix: from (1 .2 0 1 0 0) it makes 11 instead of 11.31 degrees.
      convertTransform: () => [step({ ...rounding, transformPrecision: traits.factors, degPrecision: Math.max(digits, 3) })],
      removeUnknownsAndDefaults: () =>
        hidden(step({ keepRoleAttr: true, ...(traits.modern ? { defaultAttrs: false, uselessOverrides: false } : {}) }), (root) => {
          const { dressed } = findShown(root, library);
          return (element) => (dressed.has(element) ? [...KNOWN, ...looksOf(element)] : KNOWN);
        }),
      moveElemsAttrsToGroup: () =>
        hidden(step(), (root) => {
          const { targets } = findShown(root, library);
          return (element) => (targets.has(element) ? looksOf(element) : []);
        }),
      moveGroupAttrsToElems: () =>
        hidden(step(), (root) => {
          const shown = findShown(root, library);
          return (element) => (strokeOf(element, shown) === "none" ? [] : ["transform"]);
        }),
      removeNonInheritableGroupAttrs: () => hidden(step(), () => () => KNOWN),
      convertStyleToAttrs: () => hidden(step(), contested),
      collapseGroups: () => heldApart(step()),
      cleanupIds: () => [step({ preserve: traits.keepIds })],
      removeEditorsNSData: () => [step({ additionalNamespaces: traits.editors })],
      removeHiddenElems: () => [step({ opacity0: !traits.touchable })],
      minifyStyles: () => [traits.modern ? squeeze : step(), wrap],
      removeOffCanvasPaths: () => [removeOffCanvas],
      removeDimensions: () => [removeDimensions],
      reusePaths: () => [step(), dropPrefix],
    };
    plugins.push(...around(id, make[id]?.() ?? [step()]));
  }
  return { multipass: settings.multipass, plugins, js2svg: settings.pretty ? { pretty: true, indent: 2 } : { pretty: false } };
}
