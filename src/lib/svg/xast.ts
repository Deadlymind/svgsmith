/** The drawing as SVGO holds it while its steps work, and the few helpers that our own steps need. */
import type { PluginConfig } from "svgo/browser";

export type XastNode = {
  type: string;
  name: string;
  value: string;
  attributes: Record<string, string | undefined>;
  children: XastNode[];
  data: { doctype: string };
  /** The path as SVGO has read it. It writes this down again without a look at `d`. */
  pathJS?: unknown;
};

/** A step of our own between those of SVGO. */
export const custom = (name: string, work: (root: XastNode) => void): PluginConfig => ({ name: `svgsmith-${name}`, fn: (root: XastNode) => work(root) }) as unknown as PluginConfig;

export function eachElement(node: XastNode, visit: (element: XastNode, parent: XastNode) => void): void {
  for (const child of [...node.children]) {
    if (child.type !== "element") continue;
    visit(child, node);
    eachElement(child, visit);
  }
}

export const take = (node: XastNode, parent: XastNode): void => {
  parent.children = parent.children.filter((child) => child !== node);
};

export const rootOf = (root: XastNode) => root.children.find(({ type }) => type === "element");

export const textOf = (element: XastNode): string => element.children.map(({ type, value }) => (type === "text" || type === "cdata" ? value : "")).join("");

/** What an attribute or the element's own style="…" says about a property. */
export function said({ attributes }: XastNode, name: string): string | undefined {
  const { style } = attributes;
  if (style?.includes(name)) {
    const found = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]*?)\\s*(?:!important\\s*)?(?=;|$)`, "i").exec(style);
    if (found) return found[1];
  }
  return attributes[name]?.trim();
}

/** Attributes that say how something looks. All of them are handed on to what is inside, or could be. */
export const LOOKS = /^(?:fill|stroke|color|font|text|opacity|display|visibility|marker|clip|mask|filter|cursor|letter|word|writing|direction|dominant|alignment|baseline|paint|shape|image|pointer|overflow|stop|flood|lighting|vector|style$|class$)/;
export const looksOf = ({ attributes }: XastNode): string[] => Object.keys(attributes).filter((name) => LOOKS.test(name));
