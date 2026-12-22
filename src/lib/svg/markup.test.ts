import { describe, expect, it } from "vitest";
import { applyChanges, attribute, changeAttribute, inherited, inside, property, readMarkup } from "./markup";
import { apply, IDENTITY, invert, multiply, parseTransform } from "./matrix";

const file = `<?xml version="1.0"?>
<!DOCTYPE svg [ <!ENTITY ns "http://www.w3.org/2000/svg"> ]>
<!-- <path d="not me"/> -->
<svg xmlns="&ns;" viewBox="0 0 10 10">
  <g fill='red' style="stroke: blue; stroke-width:2 !important">
    <path id="a" d="M0 0
h5"/><path fill="inherit" data-note="1 &lt; 2 &#38; 3"/>
  </g>
  <style><![CDATA[ a > b { fill: url("<") } ]]></style>
</svg>`;

describe("readMarkup", () => {
  const markup = readMarkup(file);
  if (!markup) throw new Error("Not read");

  it("finds the elements and skips comments, declarations and CDATA", () => {
    expect(markup.tags.map((tag) => tag.name)).toEqual(["svg", "g", "path", "path", "style"]);
    expect(markup.tags[2].parent?.name).toBe("g");
    expect(markup.root.children.map((tag) => tag.name)).toEqual(["g", "style"]);
  });

  it("reads values with their entities and knows where they stand", () => {
    expect(attribute(markup.root, "xmlns")).toBe("http://www.w3.org/2000/svg");
    expect(attribute(markup.tags[3], "data-note")).toBe("1 < 2 & 3");
    const d = markup.tags[2].attributes[1];
    expect(d.value).toBe("M0 0 h5");
    expect(file.slice(d.from, d.to)).toBe("M0 0\nh5");
    expect(inside(file, markup.tags[1])).toContain('<path id="a"');
    expect(file.slice(markup.tags[4].start, markup.tags[4].end)).toMatch(/^<style>.*<\/style>$/);
  });

  it("follows style attributes and inheritance", () => {
    expect(property(markup.tags[1], "stroke-width")).toBe("2");
    expect(inherited(markup.tags[3], "fill")).toBe("red");
    expect(inherited(markup.tags[2], "stroke")).toBe("blue");
    expect(inherited(markup.tags[2], "opacity")).toBeNull();
  });

  it("changes, adds and removes attributes in place", () => {
    const [, g, path] = markup.tags;
    const next = applyChanges(file, [...changeAttribute(path, "d", 'M1 1"'), ...changeAttribute(path, "role", "img"), ...changeAttribute(g, "fill", null)]);
    expect(next).toContain('<path role="img" id="a" d="M1 1&quot;"/>');
    expect(next).toContain('<g style="stroke: blue;');
    expect(next.length).toBeGreaterThan(100);
  });

  it.each(["", "text", "<svg>", "<svg></g></svg>", "<svg a=1/>", "<svg/><svg/>", '<svg a="1/>'])("refuses what is not one whole element: %s", (text) => {
    expect(readMarkup(text)).toBeNull();
  });
});

describe("transformations", () => {
  it("are applied from the inside out", () => {
    const m = parseTransform("translate(10,20) rotate(90) scale(2)");
    if (!m) throw new Error("Not read");
    const { x, y } = apply(m, 1, 0);
    expect(x).toBeCloseTo(10, 9);
    expect(y).toBeCloseTo(22, 9);
  });

  it("turn around a given centre and can be undone", () => {
    const m = parseTransform("rotate(180 5 5)");
    const back = m && invert(m);
    if (!m || !back) throw new Error("Not read");
    expect(apply(m, 0, 0).x).toBeCloseTo(10, 9);
    multiply(back, m).forEach((value, index) => expect(value).toBeCloseTo(IDENTITY[index], 9));
  });

  it("are refused when they are unknown or flat", () => {
    expect(parseTransform("rotate(1turn)")).toBeNull();
    expect(parseTransform("translate(1 2 3)")).toBeNull();
    expect(invert([0, 0, 0, 1, 0, 0])).toBeNull();
    expect(parseTransform(null)).toBe(IDENTITY);
  });
});
