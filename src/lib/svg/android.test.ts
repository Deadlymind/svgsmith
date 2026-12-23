import { describe, expect, it } from "vitest";
import { drawableName, toVectorDrawable } from "./android";

const svg = (body: string, root = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`;

describe("toVectorDrawable", () => {
  it("writes outlines, colours and strokes the way Android does", () => {
    const { xml, lost } = toVectorDrawable(svg('<path fill="#0b7a75" fill-rule="evenodd" d="M4 4h16v16z"/><path fill="none" stroke="#d9480f80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 4q4 0 4 4"/>'));
    expect(lost).toEqual([]);
    expect(xml).toBe(`<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
  <path
      android:pathData="M4,4L20,4L20,20Z"
      android:fillColor="#0B7A75"
      android:fillType="evenOdd"/>
  <path
      android:pathData="M4,4C6.667,4 8,5.333 8,8"
      android:strokeColor="#80D9480F"
      android:strokeWidth="2"
      android:strokeLineCap="round"
      android:strokeLineJoin="round"/>
</vector>
`);
  });

  it("works transformations, group opacity and an offset viewBox in", () => {
    const { xml, lost } = toVectorDrawable(svg('<g opacity=".5" transform="translate(2 0) scale(2)"><path fill-opacity=".5" d="M0 0h1"/></g><path stroke="#000" transform="scale(2)" fill="none" d="M0 1h1"/>', 'viewBox="-4 -4 8 8" width="48"'));
    expect(xml).toContain('android:pathData="M2,0L4,0"');
    expect(xml).toContain('android:fillAlpha="0.25"');
    expect(xml).toContain('android:strokeWidth="2"');
    expect(xml).toContain('android:translateX="4"');
    expect(xml).toContain('android:width="48dp"\n    android:height="48dp"');
    expect(lost).toEqual([]);
  });

  it("keeps the see-through whole as one, and says when only a part of it was", () => {
    const squares = '<path fill="#f00" d="M0 0h9v9z"/><path fill="#00f" d="M4 0h9v9z"/>';
    const whole = toVectorDrawable(svg(`<g opacity=".5"><g opacity=".5">${squares}</g></g>`));
    expect(whole.xml).toContain('android:viewportHeight="24"\n    android:alpha="0.25">');
    expect(whole.xml).not.toContain("fillAlpha");
    expect(whole.lost).toEqual([]);
    const part = toVectorDrawable(svg(`<g opacity=".5">${squares}</g><path d="M0 20h9v3z"/>`));
    expect(part.xml).toContain('android:fillAlpha="0.5"');
    expect(part.lost).toEqual(["opacity"]);
    // The stroke covers half of what is inside of it. On its own, both halves show through.
    expect(toVectorDrawable(svg('<path opacity=".5" stroke="#000" d="M0 0h9v9z"/><path d="M0 20h9v3z"/>')).lost).toEqual(["opacity"]);
  });

  const stops = '<stop stop-color="#fff"/><stop offset="100%" stop-color="#000" stop-opacity=".5"/>';

  it("turns gradients into Android's", () => {
    const { xml, lost } = toVectorDrawable(svg(`<defs><linearGradient id="a" spreadMethod="reflect">${stops}</linearGradient><linearGradient id="b" href="#a" x2="0" y2="1"/></defs><rect x="4" y="4" width="8" height="8" fill="url(#b)"/>`));
    expect(xml).toContain('xmlns:aapt="http://schemas.android.com/aapt"');
    expect(xml).toContain('<gradient android:type="linear" android:startX="4" android:startY="4" android:endX="4" android:endY="12" android:tileMode="mirror">');
    expect(xml).toContain('<item android:offset="1" android:color="#80000000"/>');
    expect(lost).toEqual([]);
  });

  it("tilts a gradient the way a wide shape does", () => {
    // From corner to corner of 100 by 50 the bands run along the other diagonal, (-100, 50). At right angles to that,
    // through the lower right corner, a line from the start ends at (40, 80).
    const { xml } = toVectorDrawable(svg(`<linearGradient id="a" x2="1" y2="1">${stops}</linearGradient><path fill="url(#a)" d="M0 0h100v50H0z"/>`));
    expect(xml).toContain('android:startX="0" android:startY="0" android:endX="40" android:endY="80"');
  });

  it("puts an oval gradient into a group that makes it oval", () => {
    // 50 to the sides and 20 up and down: the group shrinks heights to 0.4, so the outline is 2.5 times as high in it.
    const { xml, lost } = toVectorDrawable(svg(`<radialGradient id="a">${stops}</radialGradient><path fill="url(#a)" stroke="#000" d="M0 0h100v40H0z"/>`));
    expect(xml).toContain('  <group\n      android:pivotX="50"\n      android:pivotY="20"\n      android:scaleY="0.4">\n    <path\n        android:pathData="M0,-30L100,-30L100,70L0,70Z">');
    expect(xml).toContain('android:centerX="50" android:centerY="20" android:gradientRadius="50"');
    // A stroke must not be pulled along.
    expect(xml).toContain('  </group>\n  <path\n      android:pathData="M0,0L100,0L100,40L0,40Z"\n      android:strokeColor="#000000"');
    expect(lost).toEqual([]);
    expect(toVectorDrawable(svg(`<radialGradient id="a" fx=".2">${stops}</radialGradient><circle r="5" fill="url(#a)"/>`)).lost).toEqual(["gradients"]);
  });

  it("never writes a gradient that Android refuses", () => {
    const { xml, lost } = toVectorDrawable(svg('<linearGradient id="a"><stop stop-color="#0a0"/></linearGradient><radialGradient id="b" r="0"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></radialGradient><path fill="url(#a)" d="M0 0h4v4z"/><path fill="url(#b)" d="M0 0h4v4z"/><path fill="url(#none) #abcdef" stroke="url(#none)" d="M0 0h4v4z"/>'));
    expect(xml.match(/fillColor="[^"]*"/g)).toEqual(['fillColor="#00AA00"', 'fillColor="#0000FF"', 'fillColor="#ABCDEF"']);
    expect(xml).not.toMatch(/gradient|strokeColor/);
    expect(lost).toEqual([]);
  });

  it("clips only where something is cut off", () => {
    const clip = (inner: string, more = "") => toVectorDrawable(svg(`<clipPath id="c"${more}>${inner}</clipPath><g clip-path="url(#c)"><path d="M0 0h24v24z"/><path d="M0 4h9v9z"/></g><path d="M1 1h2v2z"/>`));
    expect(clip('<rect width="24" height="24" fill="#fff"/>').xml).not.toContain("clip-path");
    const { xml, lost } = clip('<circle cx="12" cy="12" r="8"/>');
    expect(xml).toMatch(/<group>\n    <clip-path\n        android:pathData="M12,4C[^"]*Z"\/>\n    <path[^>]*\/>\n    <path[^>]*\/>\n  <\/group>\n  <path\n      android:pathData="M1,1L3,1L3,3Z"/);
    expect(lost).toEqual([]);
    expect(clip('<path d="M0 8h24v8H0z"/><path d="M8 0h8v24H8z"/>').lost).toEqual(["clipping"]);
    expect(clip("<text>Hi</text>").lost).toEqual(["clipping"]);
    // A drawing in the drawing ends at its edge.
    expect(toVectorDrawable(svg('<svg x="2" y="3" width="4" height="5"><path d="M0 0h9v2z"/></svg>')).xml).toContain('<clip-path\n        android:pathData="M2,3L6,3L6,8L2,8Z"/>');
  });

  it("shows as much around the viewBox as a picture does", () => {
    // 100 by 50 in a square: a quarter of the height stays free above and below.
    const { xml } = toVectorDrawable(svg('<path d="M0 0h1"/>', 'viewBox="0 0 100 50" width="80" height="80"'));
    expect(xml).toContain('android:viewportWidth="100"\n    android:viewportHeight="100">\n  <group\n      android:translateX="0"\n      android:translateY="25">');
  });

  it("does not round a tiny drawing away", () => {
    expect(toVectorDrawable(svg('<path d="M.12345 .5l.001 0"/>', 'viewBox="0 0 1 1"')).xml).toContain('android:pathData="M0.12345,0.5L0.12445,0.5"');
  });

  it("says what got lost", () => {
    expect(toVectorDrawable(svg('<text>Hi</text><path stroke="#000" stroke-dasharray="2 2" stroke-width="1" d="M0 0h1"/>')).lost.sort()).toEqual(["dashes", "text"]);
    expect(toVectorDrawable(svg("")).lost).toEqual(["nothing"]);
    expect(toVectorDrawable(svg('<style>path:nth-child(2){fill:red}</style><path d="M0 0h1"/>')).lost).toEqual(["rules"]);
    const variables = toVectorDrawable(svg('<style>path:hover{fill:red}@font-face{src:url(a)}:root{--a:#00f}</style><path fill="var(--a)" d="M0 0h1"/>'));
    expect(variables.lost).toEqual([]);
    expect(variables.xml).toContain('fillColor="#0000FF"');
    expect(toVectorDrawable(svg('<path style="mix-blend-mode:multiply;filter:blur(2px);transform-origin:0 0" d="M0 0h1"/><marker id="m"/><path fill="none" stroke="#000" transform="scale(4 1)" marker-end="url(#m)" d="M0 0h1"/><mask id="k"/><path mask="url(#k)" fill="--x" d="M0 0h1"/>')).lost.sort()).toEqual(["blending", "colours", "filters", "markers", "masks", "strokes"]);
    expect(() => toVectorDrawable("<svg")).toThrow();
  });
});

describe("drawableName", () => {
  it.each([["Arrow Left.svg", "arrow_left"], ["24-hours.svg", "ic_24_hours"], ["錨.svg", "ic_image"]])("%s", (file, name) => {
    expect(drawableName(file)).toBe(name);
  });

  it("never gives a tiny drawing a side of zero, which Android refuses", () => {
    const { xml } = toVectorDrawable('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 .0024"><path d="M0 0h24v.0024H0z"/></svg>');
    expect(xml).toContain('android:width="24dp"');
    expect(xml).toContain('android:height="0.0024dp"');
  });
});
