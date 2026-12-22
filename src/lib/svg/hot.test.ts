import { describe, expect, it } from "vitest";
import { hotDigits, hotDigitsAround } from "./hot";

const svg = '<svg viewBox="0 0 48.25 29"><path fill="#0b7a75" d="M4.61 12.9c.35-.02 1.5.25 2 3"/><g opacity=".25"/></svg>';

describe("hot digits", () => {
  it("are the ones that one decimal less takes away", () => {
    expect(hotDigits(svg, 2)).toContain('d="M4.6<i>1</i> 12.9c.3<i>5</i>-.0<i>2</i> 1.5.2<i>5</i> 2 3"');
    expect(hotDigits(svg, 1)).toContain('d="M4.61 12<i>.9</i>c.35-.02 1<i>.5</i>.25 2 3"');
    expect(hotDigits(svg, 0)).not.toContain("<i>");
  });

  it("stay out of everything that is not a coordinate", () => {
    const html = hotDigits(svg, 2);
    expect(html).toContain('viewBox="0 0 48.25 29"');
    expect(html).toContain('opacity=".25"');
  });

  it("never let markup through", () => {
    const html = hotDigits('<svg onload="x()"><path d="<b>.12</b>"/></svg>', 2);
    expect(html.replace(/<\/?i>/g, "")).not.toMatch(/[<>]/);
    expect(html.replace(/<\/?i>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")).toBe('<svg onload="x()"><path d="<b>.12</b>"/></svg>');
  });

  it("can set one element off", () => {
    const from = svg.indexOf("<path");
    expect(hotDigitsAround(svg, 2, { from, to: svg.indexOf("/>") + 2 })).toMatch(/<mark>&lt;path fill=.*<\/i> 2 3"\/&gt;<\/mark>&lt;g/);
  });
});
