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
    const { xml } = toVectorDrawable(svg('<g opacity=".5" transform="translate(2 0) scale(2)"><path stroke="#000" fill-opacity=".5" d="M0 0h1"/></g>', 'viewBox="-4 -4 8 8" width="48"'));
    expect(xml).toContain('android:pathData="M2,0L4,0"');
    expect(xml).toContain('android:fillAlpha="0.25"');
    expect(xml).toContain('android:strokeWidth="2"');
    expect(xml).toContain('android:translateX="4"');
    expect(xml).toContain('android:width="48dp"\n    android:height="48dp"');
  });

  it("turns gradients into Android's", () => {
    const { xml, lost } = toVectorDrawable(svg('<defs><linearGradient id="a"><stop stop-color="#fff"/><stop offset="100%" stop-color="#000" stop-opacity=".5"/></linearGradient><linearGradient id="b" href="#a" x2="0" y2="1"/></defs><rect x="4" y="4" width="8" height="8" fill="url(#b)"/>'));
    expect(xml).toContain('xmlns:aapt="http://schemas.android.com/aapt"');
    expect(xml).toContain('<gradient android:type="linear" android:startX="4" android:startY="4" android:endX="4" android:endY="12">');
    expect(xml).toContain('<item android:offset="1" android:color="#80000000"/>');
    expect(lost).toEqual([]);
  });

  it("says what got lost", () => {
    expect(toVectorDrawable(svg('<text>Hi</text><path stroke="#000" stroke-dasharray="2 2" clip-path="url(#c)" d="M0 0h1"/>')).lost.sort()).toEqual(["clipping", "dashes", "text"]);
    expect(toVectorDrawable(svg("")).lost).toEqual(["nothing"]);
    expect(() => toVectorDrawable("<svg")).toThrow();
  });
});

describe("drawableName", () => {
  it.each([["Arrow Left.svg", "arrow_left"], ["24-hours.svg", "ic_24_hours"], ["錨.svg", "ic_image"]])("%s", (file, name) => {
    expect(drawableName(file)).toBe(name);
  });
});
