import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { boundsOf, cubicsOf, type Drawing, outlineBox, pointsOf, readDrawing, removeShape, snapBox, toShape, writeShape } from "./drawing";
import { moveNode, outlines, removeNode } from "./path";

const read = (body: string, root = 'viewBox="0 0 24 24"'): Drawing => {
  const drawing = readDrawing(`<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`);
  if (!drawing) throw new Error("Not read");
  return drawing;
};
const corner = (drawing: Drawing, shape = 0, node = 0) => {
  const { x, y } = pointsOf(drawing.shapes[shape])[0].nodes[node];
  return [Number(x.toFixed(4)), Number(y.toFixed(4))];
};

describe("snapBox", () => {
  it("takes the exact edge where both agree, and what was seen where they do not", () => {
    const exact = { x: 5, y: 5, width: 14, height: 14 };
    expect(snapBox({ x: 4.99, y: 4.99, width: 14.02, height: 14.02 }, exact)).toEqual(exact);
    // The tip of a mitred corner reaches further than half of the line.
    expect(snapBox({ x: 4.99, y: 2.5, width: 14.02, height: 16.51 }, exact)).toEqual({ x: 5, y: 2.5, width: 14, height: 16.5 });
    expect(snapBox({ x: 1, y: 2, width: 3, height: 4 }, null)).toEqual({ x: 1, y: 2, width: 3, height: 4 });
  });
});

describe("readDrawing", () => {
  it("finds what is drawn and leaves out what is only defined", () => {
    const drawing = read('<defs><path id="a" d="M0 0h1"/></defs><clipPath id="c"><rect width="1" height="1"/></clipPath><g display="none"><path d="M0 0h1"/></g><path d="M0 0h1"/><text>Hi</text><circle r="2"/><rect width="0" height="4"/>');
    expect(drawing.shapes.map((shape) => shape.kind)).toEqual(["path", "circle"]);
    expect(drawing.foreign).toBe(1);
  });

  it("follows transformations through groups and nested drawings", () => {
    expect(corner(read('<g transform="translate(5 5)"><g transform="scale(2)"><path d="M1 1h1"/></g></g>'))).toEqual([7, 7]);
    expect(corner(read('<svg x="2" y="2" width="10" height="20" viewBox="0 0 5 5"><path d="M0 0h1"/></svg>'))).toEqual([2, 7]);
    const strange = read('<g style="transform: rotate(3deg)"><path d="M0 0h1"/></g>');
    expect([strange.shapes.length, strange.placed]).toEqual([0, 1]);
  });

  it("reads percentages as parts of the drawing around them", () => {
    const drawing = read('<rect x="50%" width="25%" height="100%"/><circle cx="50%" cy="25%" r="10%"/><svg x="4" width="50%" height="8" viewBox="0 0 2 2"><path d="M0 0h1"/><rect width="50%" height="50%"/></svg>', 'viewBox="0 0 30 40"');
    const boxes = drawing.shapes.map((shape) => outlineBox(cubicsOf(shape)));
    expect(boxes[0]).toEqual({ x: 15, y: 0, width: 7.5, height: 40 });
    // A radius is a part of the diagonal over the root of two: 50 / 1.4142 = 35.355.
    expect(boxes[1]?.x).toBeCloseTo(15 - 3.5355, 3);
    expect(boxes[1]?.y).toBeCloseTo(10 - 3.5355, 3);
    // Two units on 15 by 8: four times as large, with 3.5 to spare on the left.
    expect(boxes[2]).toEqual({ x: 7.5, y: 0, width: 4, height: 0 });
    expect(boxes[3]).toEqual({ x: 7.5, y: 0, width: 4, height: 4 });
  });

  it("takes the version that browsers show out of Illustrator's <switch>", () => {
    const drawing = read('<switch><foreignObject requiredExtensions="http://ns.adobe.com/AdobeIllustrator/10.0/" width="1" height="1"/><i:x xmlns:i="i"/><g><path d="M1 2h1"/></g><g><circle r="2"/></g></switch>');
    expect(drawing.shapes.map((shape) => shape.kind)).toEqual(["path"]);
    expect(drawing.foreign).toBe(0);
    // Which of two languages is shown depends on the reader.
    expect(read('<switch><path systemLanguage="de" d="M0 0h1"/><path d="M0 0h1"/></switch>')).toMatchObject({ shapes: [], foreign: 1 });
  });

  it("measures a stroke that does not scale in pixels", () => {
    const drawing = read('<path transform="scale(9)" stroke="red" stroke-width="2" vector-effect="non-scaling-stroke" d="M0 0h1"/>', 'viewBox="0 0 100 100" width="50"');
    expect(drawing.shapes[0].strokeWidth).toBe(4);
  });

  it("knows inherited paint and how thick a stroke ends up", () => {
    const { shapes } = read('<g fill="none" stroke="red" stroke-width="2" transform="scale(3)"><path d="M0 0h1"/><path stroke="none" fill="#000" d="M0 0h1"/></g>');
    expect(shapes[0]).toMatchObject({ fill: "none", stroke: "red", strokeWidth: 6 });
    expect(shapes[1]).toMatchObject({ fill: "#000", stroke: null, strokeWidth: 0 });
  });

  it("uses the size when there is no viewBox", () => {
    expect(read("", 'width="40" height="20mm"').box).toMatchObject({ x: 0, y: 0, width: 40 });
    expect(readDrawing("<html/>")).toBeNull();
  });
});

describe("writeShape", () => {
  it("writes a moved point into the file and touches nothing else", () => {
    const body = '<!-- mine --><g transform="translate(10 0) scale(2)"><path class="a"   d="M1,1 h4 v4z" /></g><path d="M0 0h3"/>';
    const drawing = read(body);
    const target = toShape(drawing.shapes[0], 20, 4);
    if (!target) throw new Error("Flat");
    const next = writeShape(drawing, drawing.shapes[0], moveNode(drawing.shapes[0].segments, { outline: 0, node: 1 }, target.x, target.y), 2);
    expect(next).toContain('<!-- mine --><g transform="translate(10 0) scale(2)"><path class="a"   d="M1,1l4 1v3z" /></g><path d="M0 0h3"/>');
  });

  it("keeps lines and polygons what they are", () => {
    const drawing = read('<line x1="1" y1="1" x2="5" y2="5"/><polygon points="0 0 4,0 4,4"/>');
    const [line, polygon] = drawing.shapes;
    expect(writeShape(drawing, line, moveNode(line.segments, { outline: 0, node: 1 }, 6.25, 5), 2)).toContain('<line x1="1" y1="1" x2="6.25" y2="5"/>');
    expect(writeShape(drawing, polygon, moveNode(polygon.segments, { outline: 0, node: 2 }, 4, 5), 0)).toContain('<polygon points="0,0 4,0 4,5"/>');
    expect(writeShape(drawing, polygon, removeNode(polygon.segments, { outline: 0, node: 2 }) ?? [], 0)).toContain('<polygon points="0,0 4,0"/>');
  });

  it("turns a circle into a path when it gets corners", () => {
    const drawing = read('<circle fill="red" cx="5" cy="5" r="4"><title>Ring</title></circle>');
    const [circle] = drawing.shapes;
    expect(outlines(circle.segments)[0].nodes).toHaveLength(4);
    const next = writeShape(drawing, circle, moveNode(circle.segments, { outline: 0, node: 0 }, 5, 0), 2);
    expect(next).toMatch(/<path d="M5 0C[^"]*Z" fill="red"><title>Ring<\/title><\/path>/);
    expect(read(next.slice(next.indexOf("<path"), next.lastIndexOf("</svg>"))).shapes[0].kind).toBe("path");
  });

  it("keeps the colours that a style sheet gives by the name of an element", () => {
    const drawing = read('<style>rect{fill:red}path{stroke:blue}</style><rect x="2" y="2" width="4" height="4"/><path d="M0 0h1"/>');
    const [rect, path] = drawing.shapes;
    expect([rect.fill, rect.stroke, path.fill, path.stroke]).toEqual(["red", null, null, "blue"]);
    const next = writeShape(drawing, rect, moveNode(rect.segments, { outline: 0, node: 2 }, 6, 8), 2);
    expect(next).toContain('style="fill:red;stroke:unset"');
    const [made] = readDrawing(next)?.shapes ?? [];
    expect([made.kind, made.fill, made.stroke]).toEqual(["path", "red", null]);
  });

  it("does not touch what CSS puts somewhere else", () => {
    const drawing = read('<style>.a{transform:rotate(45deg)}.b{r:4px}</style><path class="a" d="M0 0h9"/><circle class="b" r="2"/><path transform="rotate(9)" transform-origin="12 12" d="M0 0h9"/><path d="M1 1h2"/>');
    expect([drawing.shapes.length, drawing.placed]).toEqual([1, 3]);
  });

  it("removes a whole element with its line", () => {
    const drawing = read('\n  <path d="M0 0h1"/>\n  <path d="M0 0h2"/>\n');
    expect(removeShape(drawing, drawing.shapes[0])).toContain('viewBox="0 0 24 24">\n  <path d="M0 0h2"/>\n</svg>');
  });
});

describe("boundsOf", () => {
  it("measures curves, strokes and transformations", () => {
    expect(boundsOf(read('<path d="M0 10C0 0 10 0 10 10"/>'))).toMatchObject({ x: 0, y: 2.5, width: 10, height: 7.5 });
    expect(boundsOf(read('<g transform="scale(2)"><path fill="none" stroke="red" stroke-width="2" d="M2 2h4"/></g>'))).toEqual({ x: 2, y: 2, width: 12, height: 4 });
    const circle = boundsOf(read('<circle cx="12" cy="12" r="10"/>'));
    expect(circle?.x).toBeCloseTo(2, 2);
    expect(circle?.width).toBeCloseTo(20, 2);
  });

  it("leaves to the browser what only a browser can measure", () => {
    expect(boundsOf(read('<path d="M0 0h1v1z"/><text>Hi</text>'))).toBeNull();
    expect(boundsOf(read('<path filter="url(#a)" d="M0 0h1v1z"/>'))).toBeNull();
    expect(boundsOf(read('<path marker-end="url(#a)" d="M0 0h1v1z"/>'))).toBeNull();
    expect(boundsOf(read('<path fill="none" d="M0 0h1v1z"/>'))).toBeNull();
  });

  it("agrees with the size of the rhinoceros", () => {
    const drawing = readDrawing(readFileSync("public/samples/rhinoceros.svg", "utf8"));
    const box = drawing && boundsOf(drawing);
    expect(drawing?.shapes).toHaveLength(31);
    expect(box && box.x > 0 && box.y > 0 && box.x + box.width < 48 && box.y + box.height < 29).toBe(true);
  });
});

describe("the part of the plane a picture shows", () => {
  const frame = (root: string) => {
    const { area, size } = read("", root);
    return [area.x, area.y, area.width, area.height, size.width, size.height].map((value) => Number(value.toFixed(3)));
  };

  it("is the viewBox as long as the proportions agree", () => {
    expect(frame('viewBox="2 3 24 12"')).toEqual([2, 3, 24, 12, 24, 12]);
    expect(frame('viewBox="0 0 24 12" width="240"')).toEqual([0, 0, 24, 12, 240, 120]);
    expect(frame('width="40" height="20"')).toEqual([0, 0, 40, 20, 40, 20]);
  });

  it("grows around the viewBox when width and height are wider than it", () => {
    expect(frame('viewBox="0 0 10 10" width="40" height="20"')).toEqual([-5, 0, 20, 10, 40, 20]);
    expect(frame('viewBox="0 0 10 10" width="40" height="20" preserveAspectRatio="xMinYMid"')).toEqual([0, 0, 20, 10, 40, 20]);
    expect(frame('viewBox="0 0 10 10" width="40" height="20" preserveAspectRatio="xMidYMid slice"')).toEqual([0, 2.5, 10, 5, 40, 20]);
    expect(frame('viewBox="0 0 10 10" width="40" height="20" preserveAspectRatio="none"')).toEqual([0, 0, 10, 10, 40, 20]);
  });
});
