/**
 * What a <use> does to the drawing it shows.
 *
 * The element is drawn a second time, and there it inherits from the <use> and not from its own parents. SVGO
 * judges by the place where the element stands. It deletes fill="#000" since black is what comes out anyway, and
 * then a red <use> paints the shape red. It drops the last line of an outline without a stroke, and then the <use>
 * draws one. In a sprite sheet the <use> stands in another file, where nobody can look.
 */
import { eachElement, looksOf, said, type XastNode } from "./xast";

export type Shown = {
  /** What a <use> points at. These must keep what they say about themselves. */
  targets: ReadonlySet<XastNode>;
  /** Everything in them that inherits something else there than here. */
  dressed: ReadonlySet<XastNode>;
  /** What such an element, or a parent that is shown along with it, says about a property. Undefined when that is up to the <use>. */
  within: (element: XastNode, name: string) => string | undefined;
};

/** `elsewhere`: the pages that show these drawings are not known. */
export function findShown(root: XastNode, elsewhere: boolean): Shown {
  const parents = new Map<XastNode, XastNode>();
  const ids = new Map<string, XastNode>();
  const uses: XastNode[] = [];
  let sheet = false;
  eachElement(root, (element, parent) => {
    parents.set(element, parent);
    const { id } = element.attributes;
    if (id !== undefined && !ids.has(id)) ids.set(id, element);
    if (element.name === "use") uses.push(element);
    if (element.name === "style") sheet = true;
  });
  const targetOf = ({ attributes }: XastNode) => ids.get((attributes.href ?? attributes["xlink:href"] ?? "").trim().replace(/^#/, ""));
  // The outermost <svg> speaks to both places alike.
  const told = (element: XastNode | undefined): boolean => {
    const parent = element && parents.get(element);
    return Boolean(element && parent?.type === "element" && (looksOf(element).length > 0 || told(parent)));
  };

  const targets = new Set<XastNode>(elsewhere ? ids.values() : []);
  const dressed = new Set<XastNode>();
  const dress = (element: XastNode) => {
    if (dressed.has(element)) return;
    dressed.add(element);
    const next = element.name === "use" ? targetOf(element) : undefined;
    if (next) dress(next);
    for (const child of element.children) if (child.type === "element") dress(child);
  };
  for (const use of uses) {
    const target = targetOf(use);
    if (!target) continue;
    targets.add(target);
    if (sheet || told(use) || told(parents.get(target))) dress(target);
  }
  if (elsewhere) for (const target of targets) dress(target);

  const within = (element: XastNode, name: string): string | undefined => {
    for (let one: XastNode | undefined = element; one; one = targets.has(one) ? undefined : parents.get(one)) {
      const value = said(one, name);
      if (value !== undefined) return value;
    }
    return undefined;
  };
  return { targets, dressed, within };
}
